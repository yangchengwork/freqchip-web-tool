use crate::crc32;
use crate::protocol::codec::{encode, encode_handshake, Packet, HEADER_SIZE};
use crate::protocol::opcode::Opcode;
use crate::resource::package::RamcodeData;
use crate::types::baud_rate_from_index;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BurnConfig {
    pub chip_id: String,
    pub baud_rate_index: u8,
    pub firmware_start_address: u32,
    pub chip_erase: bool,
    pub erase_length: u32,
    pub auto_restart: bool,
    pub ramcode: RamcodeData,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum BurnStep {
    Handshake,
    StorageStatus,
    BaudChange,
    FlashUnprotect,
    Erase,
    WriteFlash,
    FlashProtect,
    CrcVerify,
    Done,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind")]
pub enum OperationEvent {
    StepChange { step: BurnStep },
    Progress { bytes_done: u64, bytes_total: u64 },
    Log { level: LogLevel, message: String },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum LogLevel {
    #[serde(rename = "info")]
    Info,
    #[serde(rename = "warn")]
    Warn,
    #[serde(rename = "error")]
    Error,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum EngineEvent {
    Start {
        config: BurnConfig,
        #[serde(with = "serde_bytes")]
        firmware_data: Vec<u8>,
    },
    RxBytes {
        #[serde(with = "serde_bytes")]
        bytes: Vec<u8>,
    },
    WriteCompleted,
    Reconfigured,
    DeadlineFired { timer_id: u32 },
    Disconnected,
    CancelRequested,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum EngineEffect {
    TransportWrite {
        request_id: u32,
        #[serde(with = "serde_bytes")]
        bytes: Vec<u8>,
    },
    ReconfigureSerial {
        request_id: u32,
        baud_rate: u32,
    },
    CloseTransport,
    ArmTimer {
        timer_id: u32,
        delay_ms: u64,
    },
    CancelTimer {
        timer_id: u32,
    },
    OperationEvent {
        event: OperationEvent,
    },
    Finished {
        success: bool,
        error: Option<String>,
        duration_ms: u64,
        bytes_written: u64,
        crc_match: bool,
    },
}

const HANDSHAKE_TIMEOUT_MS: u64 = 5000;
const COMMAND_TIMEOUT_MS: u64 = 10000;
const ERASE_TIMEOUT_MS: u64 = 60000;
const BLOCK_SIZE: u32 = 0x1000;

enum State {
    Idle,
    WaitingForHandshakeBanner { rx_buf: Vec<u8> },
    WaitingForHandshakeOk { rx_buf: Vec<u8> },
    WaitingForStorageStatus { rx_buf: Vec<u8> },
    WaitingForBaudChangeAck { rx_buf: Vec<u8>, baud_rate_index: u8 },
    WaitingForReconfigure,
    SendingRamCode {
        step: BurnStep,
        data: Vec<u8>,
        download_address: u32,
        execution_address: u32,
        offset: usize,
        max_packet_size: usize,
    },
    WaitingForExecuteEnd { after: PostExecuteAction },
    ErasingBlock {
        current_address: u32,
        end_address: u32,
    },
    WaitingForChipEraseAck,
    WritingFlash {
        offset: usize,
    },
    WaitingForCrcResult { expected_crc: u32, bytes_written: u64 },
    Finished,
}

#[derive(Clone)]
enum PostExecuteAction {
    StartErase { chip_erase: bool, start_address: u32, erase_length: u32 },
    StartCrcVerify,
}

pub struct SerialEngine {
    state: State,
    config: Option<BurnConfig>,
    firmware_data: Vec<u8>,
    request_id: u32,
    timer_id_counter: u32,
    active_timer_id: Option<u32>,
}

impl SerialEngine {
    pub fn new() -> Self {
        Self {
            state: State::Idle,
            config: None,
            firmware_data: Vec::new(),
            request_id: 0,
            timer_id_counter: 0,
            active_timer_id: None,
        }
    }

    fn next_request_id(&mut self) -> u32 {
        self.request_id = self.request_id.wrapping_add(1);
        self.request_id
    }

    fn next_timer_id(&mut self) -> u32 {
        self.timer_id_counter = self.timer_id_counter.wrapping_add(1);
        self.timer_id_counter
    }

    fn cancel_active_timer(&mut self, effects: &mut Vec<EngineEffect>) {
        if let Some(timer_id) = self.active_timer_id.take() {
            effects.push(EngineEffect::CancelTimer { timer_id });
        }
    }

    fn arm_timer(&mut self, effects: &mut Vec<EngineEffect>, delay_ms: u64) {
        self.cancel_active_timer(effects);
        let timer_id = self.next_timer_id();
        self.active_timer_id = Some(timer_id);
        effects.push(EngineEffect::ArmTimer { timer_id, delay_ms });
    }

    fn fail(&mut self, effects: &mut Vec<EngineEffect>, error: &str) {
        self.cancel_active_timer(effects);
        effects.push(EngineEffect::OperationEvent {
            event: OperationEvent::Log {
                level: LogLevel::Error,
                message: error.to_string(),
            },
        });
        effects.push(EngineEffect::CloseTransport);
        effects.push(EngineEffect::Finished {
            success: false,
            error: Some(error.to_string()),
            duration_ms: 0,
            bytes_written: 0,
            crc_match: false,
        });
        self.state = State::Finished;
    }

    pub fn handle_event(&mut self, event: EngineEvent) -> Vec<EngineEffect> {
        let mut effects = Vec::new();

        match event {
            EngineEvent::Start { config, firmware_data } => {
                if !matches!(self.state, State::Idle | State::Finished) {
                    self.fail(&mut effects, "Engine already running");
                    return effects;
                }

                self.config = Some(config.clone());
                self.firmware_data = firmware_data;
                self.request_id = 0;

                effects.push(EngineEffect::OperationEvent {
                    event: OperationEvent::StepChange { step: BurnStep::Handshake },
                });
                effects.push(EngineEffect::OperationEvent {
                    event: OperationEvent::Log {
                        level: LogLevel::Info,
                        message: format!("开始烧录 {} 芯片", config.chip_id),
                    },
                });

                self.arm_timer(&mut effects, HANDSHAKE_TIMEOUT_MS);
                self.state = State::WaitingForHandshakeBanner { rx_buf: Vec::new() };
            }

            EngineEvent::RxBytes { bytes } => {
                self.handle_rx(&mut effects, bytes);
            }

            EngineEvent::WriteCompleted => {}

            EngineEvent::Reconfigured => {
                if let State::WaitingForReconfigure = self.state {
                    self.start_sending_ramcode(&mut effects, BurnStep::FlashUnprotect);
                }
            }

            EngineEvent::DeadlineFired { timer_id } => {
                if self.active_timer_id == Some(timer_id) {
                    self.fail(&mut effects, "操作超时");
                }
            }

            EngineEvent::Disconnected => {
                if !matches!(self.state, State::Idle | State::Finished) {
                    self.fail(&mut effects, "设备已断开连接");
                }
                self.state = State::Idle;
            }

            EngineEvent::CancelRequested => {
                if !matches!(self.state, State::Idle | State::Finished) {
                    self.cancel_active_timer(&mut effects);
                    effects.push(EngineEffect::OperationEvent {
                        event: OperationEvent::Log {
                            level: LogLevel::Info,
                            message: "用户取消操作".to_string(),
                        },
                    });
                    effects.push(EngineEffect::CloseTransport);
                    effects.push(EngineEffect::Finished {
                        success: false,
                        error: Some("Cancelled".to_string()),
                        duration_ms: 0,
                        bytes_written: 0,
                        crc_match: false,
                    });
                    self.state = State::Finished;
                }
            }
        }

        effects
    }

    fn handle_rx(&mut self, effects: &mut Vec<EngineEffect>, bytes: Vec<u8>) {
        // Take state out to avoid borrow conflicts
        let state = std::mem::replace(&mut self.state, State::Idle);

        let (new_state, _should_fail) = match state {
            State::WaitingForHandshakeBanner { mut rx_buf } => {
                rx_buf.extend_from_slice(&bytes);
                let text = String::from_utf8_lossy(&rx_buf);

                if text.contains("freqchip") {
                    self.cancel_active_timer(effects);
                    effects.push(EngineEffect::OperationEvent {
                        event: OperationEvent::Log {
                            level: LogLevel::Info,
                            message: "收到设备握手".to_string(),
                        },
                    });

                    let config = self.config.as_ref().unwrap().clone();
                    let req_id = self.next_request_id();
                    effects.push(EngineEffect::TransportWrite {
                        request_id: req_id,
                        bytes: encode_handshake(&config.ramcode.handshake),
                    });

                    self.arm_timer(effects, HANDSHAKE_TIMEOUT_MS);
                    (State::WaitingForHandshakeOk { rx_buf: Vec::new() }, false)
                } else {
                    (State::WaitingForHandshakeBanner { rx_buf }, false)
                }
            }

            State::WaitingForHandshakeOk { mut rx_buf } => {
                rx_buf.extend_from_slice(&bytes);
                let text = String::from_utf8_lossy(&rx_buf);

                if text.contains("ok") {
                    self.cancel_active_timer(effects);

                    effects.push(EngineEffect::OperationEvent {
                        event: OperationEvent::StepChange { step: BurnStep::StorageStatus },
                    });

                    let req_id = self.next_request_id();
                    let packet = Packet {
                        opcode: Opcode::GetType,
                        address: 0,
                        data: vec![],
                    };
                    effects.push(EngineEffect::TransportWrite {
                        request_id: req_id,
                        bytes: encode(&packet),
                    });

                    self.arm_timer(effects, COMMAND_TIMEOUT_MS);
                    (State::WaitingForStorageStatus { rx_buf: Vec::new() }, false)
                } else {
                    (State::WaitingForHandshakeOk { rx_buf }, false)
                }
            }

            State::WaitingForStorageStatus { mut rx_buf } => {
                rx_buf.extend_from_slice(&bytes);

                if rx_buf.len() >= HEADER_SIZE && rx_buf[1] == 0x01 {
                    self.cancel_active_timer(effects);

                    effects.push(EngineEffect::OperationEvent {
                        event: OperationEvent::StepChange { step: BurnStep::BaudChange },
                    });

                    let config = self.config.as_ref().unwrap().clone();
                    let req_id = self.next_request_id();
                    let packet = Packet {
                        opcode: Opcode::ChangeBaudrate,
                        address: config.baud_rate_index as u32,
                        data: vec![],
                    };
                    effects.push(EngineEffect::TransportWrite {
                        request_id: req_id,
                        bytes: encode(&packet),
                    });

                    self.arm_timer(effects, COMMAND_TIMEOUT_MS);
                    (State::WaitingForBaudChangeAck {
                        rx_buf: Vec::new(),
                        baud_rate_index: config.baud_rate_index,
                    }, false)
                } else {
                    (State::WaitingForStorageStatus { rx_buf }, false)
                }
            }

            State::WaitingForBaudChangeAck { mut rx_buf, baud_rate_index } => {
                rx_buf.extend_from_slice(&bytes);

                if rx_buf.len() >= HEADER_SIZE && rx_buf[0] == Opcode::ChangeBaudrateAck as u8 {
                    self.cancel_active_timer(effects);

                    let baud_rate = baud_rate_from_index(baud_rate_index).unwrap_or(115200);
                    effects.push(EngineEffect::OperationEvent {
                        event: OperationEvent::Log {
                            level: LogLevel::Info,
                            message: format!("切换波特率到 {}", baud_rate),
                        },
                    });

                    let req_id = self.next_request_id();
                    effects.push(EngineEffect::ReconfigureSerial {
                        request_id: req_id,
                        baud_rate,
                    });

                    (State::WaitingForReconfigure, false)
                } else {
                    (State::WaitingForBaudChangeAck { rx_buf, baud_rate_index }, false)
                }
            }

            State::SendingRamCode { step, data, download_address, mut offset, max_packet_size, execution_address } => {
                if bytes.len() >= HEADER_SIZE && bytes[0] == Opcode::WriteRamAck as u8 {
                    self.cancel_active_timer(effects);

                    if offset >= data.len() {
                        let exec_addr = execution_address;
                        let after = match step {
                            BurnStep::FlashUnprotect => {
                                let config = self.config.as_ref().unwrap();
                                let chip_erase = config.chip_erase && config.ramcode.flash_support_chip_erase;
                                PostExecuteAction::StartErase {
                                    chip_erase,
                                    start_address: config.firmware_start_address,
                                    erase_length: config.erase_length,
                                }
                            }
                            BurnStep::FlashProtect => PostExecuteAction::StartCrcVerify,
                            _ => PostExecuteAction::StartCrcVerify,
                        };

                        let req_id = self.next_request_id();
                        let packet = Packet {
                            opcode: Opcode::ExecuteCode,
                            address: exec_addr,
                            data: vec![],
                        };
                        effects.push(EngineEffect::TransportWrite {
                            request_id: req_id,
                            bytes: encode(&packet),
                        });

                        self.arm_timer(effects, COMMAND_TIMEOUT_MS);
                        (State::WaitingForExecuteEnd { after }, false)
                    } else {
                        let end = std::cmp::min(offset + max_packet_size, data.len());
                        let chunk = data[offset..end].to_vec();
                        let addr = download_address + offset as u32;

                        let req_id = self.next_request_id();
                        let packet = Packet {
                            opcode: Opcode::WriteRam,
                            address: addr,
                            data: chunk,
                        };
                        effects.push(EngineEffect::TransportWrite {
                            request_id: req_id,
                            bytes: encode(&packet),
                        });

                        offset = end;
                        self.arm_timer(effects, COMMAND_TIMEOUT_MS);
                        (State::SendingRamCode { step, data, download_address, offset, max_packet_size, execution_address }, false)
                    }
                } else {
                    (State::SendingRamCode { step, data, download_address, offset, max_packet_size, execution_address }, false)
                }
            }

            State::WaitingForExecuteEnd { after } => {
                if bytes.len() >= HEADER_SIZE && bytes[0] == Opcode::ExecuteCodeEnd as u8 {
                    self.cancel_active_timer(effects);

                    match after.clone() {
                        PostExecuteAction::StartErase { chip_erase, start_address, erase_length } => {
                            effects.push(EngineEffect::OperationEvent {
                                event: OperationEvent::StepChange { step: BurnStep::Erase },
                            });

                            if chip_erase {
                                let req_id = self.next_request_id();
                                let packet = Packet {
                                    opcode: Opcode::ChipErase,
                                    address: 0,
                                    data: vec![],
                                };
                                effects.push(EngineEffect::TransportWrite {
                                    request_id: req_id,
                                    bytes: encode(&packet),
                                });
                                self.arm_timer(effects, ERASE_TIMEOUT_MS);
                                (State::WaitingForChipEraseAck, false)
                            } else {
                                let req_id = self.next_request_id();
                                let packet = Packet {
                                    opcode: Opcode::BlockErase,
                                    address: start_address,
                                    data: vec![],
                                };
                                effects.push(EngineEffect::TransportWrite {
                                    request_id: req_id,
                                    bytes: encode(&packet),
                                });
                                self.arm_timer(effects, ERASE_TIMEOUT_MS);
                                (State::ErasingBlock {
                                    current_address: start_address,
                                    end_address: start_address + erase_length,
                                }, false)
                            }
                        }
                        PostExecuteAction::StartCrcVerify => {
                            self.start_crc_verify(effects);
                            (State::Finished, false) // Will be set properly by start_crc_verify
                        }
                    }
                } else {
                    (State::WaitingForExecuteEnd { after }, false)
                }
            }

            State::ErasingBlock { mut current_address, end_address } => {
                if bytes.len() >= HEADER_SIZE && bytes[0] == Opcode::BlockEraseAck as u8 {
                    self.cancel_active_timer(effects);
                    current_address += BLOCK_SIZE;

                    if current_address < end_address {
                        let req_id = self.next_request_id();
                        let packet = Packet {
                            opcode: Opcode::BlockErase,
                            address: current_address,
                            data: vec![],
                        };
                        effects.push(EngineEffect::TransportWrite {
                            request_id: req_id,
                            bytes: encode(&packet),
                        });
                        self.arm_timer(effects, ERASE_TIMEOUT_MS);
                        (State::ErasingBlock { current_address, end_address }, false)
                    } else {
                        effects.push(EngineEffect::OperationEvent {
                            event: OperationEvent::Log {
                                level: LogLevel::Info,
                                message: "擦除完成".to_string(),
                            },
                        });
                        self.start_writing_flash(effects);
                        (State::Finished, false) // Will be set properly by start_writing_flash
                    }
                } else {
                    (State::ErasingBlock { current_address, end_address }, false)
                }
            }

            State::WaitingForChipEraseAck => {
                if bytes.len() >= HEADER_SIZE && bytes[0] == Opcode::ChipEraseAck as u8 {
                    self.cancel_active_timer(effects);
                    effects.push(EngineEffect::OperationEvent {
                        event: OperationEvent::Log {
                            level: LogLevel::Info,
                            message: "整片擦除完成".to_string(),
                        },
                    });
                    self.start_writing_flash(effects);
                    (State::Finished, false) // Will be set properly by start_writing_flash
                } else {
                    (State::WaitingForChipEraseAck, false)
                }
            }

            State::WritingFlash { mut offset } => {
                if bytes.len() >= HEADER_SIZE && bytes[0] == Opcode::WriteAck as u8 {
                    self.cancel_active_timer(effects);

                    if offset >= self.firmware_data.len() {
                        effects.push(EngineEffect::OperationEvent {
                            event: OperationEvent::Log {
                                level: LogLevel::Info,
                                message: "固件写入完成".to_string(),
                            },
                        });
                        self.start_sending_ramcode(effects, BurnStep::FlashProtect);
                        (State::Finished, false) // Will be set properly by start_sending_ramcode
                    } else {
                        let config = self.config.as_ref().unwrap().clone();
                        let max_pkt = config.ramcode.max_packet_size as usize;
                        let end = std::cmp::min(offset + max_pkt, self.firmware_data.len());
                        let chunk = self.firmware_data[offset..end].to_vec();
                        let addr = config.firmware_start_address + offset as u32;

                        let req_id = self.next_request_id();
                        let packet = Packet {
                            opcode: Opcode::Write,
                            address: addr,
                            data: chunk,
                        };
                        effects.push(EngineEffect::TransportWrite {
                            request_id: req_id,
                            bytes: encode(&packet),
                        });

                        effects.push(EngineEffect::OperationEvent {
                            event: OperationEvent::Progress {
                                bytes_done: end as u64,
                                bytes_total: self.firmware_data.len() as u64,
                            },
                        });

                        offset = end;
                        self.arm_timer(effects, COMMAND_TIMEOUT_MS);
                        (State::WritingFlash { offset }, false)
                    }
                } else {
                    (State::WritingFlash { offset }, false)
                }
            }

            State::WaitingForCrcResult { expected_crc, bytes_written } => {
                if bytes.len() >= HEADER_SIZE + 4 && bytes[0] == Opcode::CalcCrc32M3Ack as u8 {
                    self.cancel_active_timer(effects);

                    let device_crc = u32::from_le_bytes([bytes[1], bytes[2], bytes[3], bytes[4]]);
                    let crc_match = device_crc == expected_crc;

                    effects.push(EngineEffect::OperationEvent {
                        event: OperationEvent::Log {
                            level: if crc_match { LogLevel::Info } else { LogLevel::Error },
                            message: format!(
                                "CRC 校验: 设备={:08X}, 期望={:08X}, {}",
                                device_crc, expected_crc, if crc_match { "通过" } else { "失败" }
                            ),
                        },
                    });

                    let config = self.config.as_ref().unwrap().clone();
                    if crc_match && config.auto_restart {
                        let req_id = self.next_request_id();
                        let packet = Packet {
                            opcode: Opcode::Disconnect,
                            address: 3,
                            data: vec![],
                        };
                        effects.push(EngineEffect::TransportWrite {
                            request_id: req_id,
                            bytes: encode(&packet),
                        });
                    }

                    effects.push(EngineEffect::OperationEvent {
                        event: OperationEvent::StepChange { step: BurnStep::Done },
                    });
                    effects.push(EngineEffect::Finished {
                        success: crc_match,
                        error: if crc_match { None } else { Some("CRC mismatch".to_string()) },
                        duration_ms: 0,
                        bytes_written,
                        crc_match,
                    });
                    (State::Finished, false)
                } else {
                    (State::WaitingForCrcResult { expected_crc, bytes_written }, false)
                }
            }

            other => (other, false),
        };

        self.state = new_state;
    }

    fn start_sending_ramcode(&mut self, effects: &mut Vec<EngineEffect>, step: BurnStep) {
        let config = self.config.as_ref().unwrap().clone();
        let entry = match step {
            BurnStep::FlashUnprotect => {
                effects.push(EngineEffect::OperationEvent {
                    event: OperationEvent::StepChange { step: BurnStep::FlashUnprotect },
                });
                effects.push(EngineEffect::OperationEvent {
                    event: OperationEvent::Log {
                        level: LogLevel::Info,
                        message: "发送解保护代码".to_string(),
                    },
                });
                config.ramcode.flash_unprotect.clone()
            }
            BurnStep::FlashProtect => {
                effects.push(EngineEffect::OperationEvent {
                    event: OperationEvent::StepChange { step: BurnStep::FlashProtect },
                });
                effects.push(EngineEffect::OperationEvent {
                    event: OperationEvent::Log {
                        level: LogLevel::Info,
                        message: "发送保护代码".to_string(),
                    },
                });
                config.ramcode.flash_protect.clone()
            }
            _ => return,
        };

        let max_pkt = config.ramcode.max_packet_size as usize;
        let first_chunk_end = std::cmp::min(max_pkt, entry.bytes.len());
        let first_chunk = entry.bytes[..first_chunk_end].to_vec();

        let req_id = self.next_request_id();
        let packet = Packet {
            opcode: Opcode::WriteRam,
            address: entry.download_address,
            data: first_chunk,
        };
        effects.push(EngineEffect::TransportWrite {
            request_id: req_id,
            bytes: encode(&packet),
        });

        self.arm_timer(effects, COMMAND_TIMEOUT_MS);
        self.state = State::SendingRamCode {
            step,
            data: entry.bytes,
            download_address: entry.download_address,
            execution_address: entry.execution_address,
            offset: first_chunk_end,
            max_packet_size: max_pkt,
        };
    }

    fn start_writing_flash(&mut self, effects: &mut Vec<EngineEffect>) {
        effects.push(EngineEffect::OperationEvent {
            event: OperationEvent::StepChange { step: BurnStep::WriteFlash },
        });

        let config = self.config.as_ref().unwrap().clone();
        let max_pkt = config.ramcode.max_packet_size as usize;
        let first_chunk_end = std::cmp::min(max_pkt, self.firmware_data.len());
        let first_chunk = self.firmware_data[..first_chunk_end].to_vec();

        let req_id = self.next_request_id();
        let packet = Packet {
            opcode: Opcode::Write,
            address: config.firmware_start_address,
            data: first_chunk,
        };
        effects.push(EngineEffect::TransportWrite {
            request_id: req_id,
            bytes: encode(&packet),
        });

        effects.push(EngineEffect::OperationEvent {
            event: OperationEvent::Progress {
                bytes_done: first_chunk_end as u64,
                bytes_total: self.firmware_data.len() as u64,
            },
        });

        self.arm_timer(effects, COMMAND_TIMEOUT_MS);
        self.state = State::WritingFlash {
            offset: first_chunk_end,
        };
    }

    fn start_crc_verify(&mut self, effects: &mut Vec<EngineEffect>) {
        effects.push(EngineEffect::OperationEvent {
            event: OperationEvent::StepChange { step: BurnStep::CrcVerify },
        });
        effects.push(EngineEffect::OperationEvent {
            event: OperationEvent::Log {
                level: LogLevel::Info,
                message: "校验 CRC32".to_string(),
            },
        });

        let config = self.config.as_ref().unwrap().clone();
        let expected_crc = crc32::crc32(&self.firmware_data);
        let firmware_len = self.firmware_data.len() as u32;

        let req_id = self.next_request_id();
        let mut data = vec![0u8; 8];
        data[0..4].copy_from_slice(&firmware_len.to_le_bytes());
        data[4..8].copy_from_slice(&0u32.to_le_bytes());

        let packet = Packet {
            opcode: Opcode::CalcCrc32M3,
            address: config.firmware_start_address,
            data,
        };
        effects.push(EngineEffect::TransportWrite {
            request_id: req_id,
            bytes: encode(&packet),
        });

        self.arm_timer(effects, COMMAND_TIMEOUT_MS);
        self.state = State::WaitingForCrcResult {
            expected_crc,
            bytes_written: self.firmware_data.len() as u64,
        };
    }
}

impl Default for SerialEngine {
    fn default() -> Self {
        Self::new()
    }
}
