use crate::ble::types::*;
use crate::crc32;

/// BLE OTA 状态机
pub struct BleOtaEngine {
    state: BleState,
    config: Option<BleOtaConfig>,
    firmware_data: Vec<u8>,
    offset: usize,
    chunk_size: usize,
}

enum BleState {
    Idle,
    WaitingForConnect,
    WaitingForServices,
    WaitingForNotifications,
    WaitingForOtaMode,
    Transferring,
    WaitingForVerify,
    WaitingForActivate,
    Finished,
}

impl BleOtaEngine {
    pub fn new() -> Self {
        Self {
            state: BleState::Idle,
            config: None,
            firmware_data: Vec::new(),
            offset: 0,
            chunk_size: 244, // 默认 MTU - 3 (ATT header)
        }
    }

    pub fn handle_event(&mut self, event: BleEvent) -> Vec<BleEffect> {
        let mut effects = Vec::new();

        match event {
            BleEvent::Start { config, firmware_data } => {
                if !matches!(self.state, BleState::Idle | BleState::Finished) {
                    effects.push(BleEffect::Finished {
                        success: false,
                        error: Some("Already running".to_string()),
                        bytes_written: 0,
                    });
                    return effects;
                }

                self.config = Some(config.clone());
                self.firmware_data = firmware_data;
                self.offset = 0;

                if let Some(cfg) = &self.config {
                    self.chunk_size = (cfg.mtu as usize).saturating_sub(3);
                }

                effects.push(BleEffect::OperationEvent {
                    event: BleOperationEvent::StepChange {
                        step: BleOtaStep::Connect,
                    },
                });
                effects.push(BleEffect::OperationEvent {
                    event: BleOperationEvent::Log {
                        level: "info".to_string(),
                        message: "开始 BLE OTA".to_string(),
                    },
                });

                self.state = BleState::WaitingForConnect;
            }

            BleEvent::Connected => {
                if let BleState::WaitingForConnect = self.state {
                    effects.push(BleEffect::OperationEvent {
                        event: BleOperationEvent::StepChange {
                            step: BleOtaStep::DiscoverServices,
                        },
                    });
                    effects.push(BleEffect::OperationEvent {
                        event: BleOperationEvent::Log {
                            level: "info".to_string(),
                            message: "设备已连接，发现服务".to_string(),
                        },
                    });
                    self.state = BleState::WaitingForServices;
                }
            }

            BleEvent::Notification { data } => {
                // 处理通知数据（协议响应）
                match self.state {
                    BleState::WaitingForServices => {
                        // 服务发现完成
                        effects.push(BleEffect::OperationEvent {
                            event: BleOperationEvent::StepChange {
                                step: BleOtaStep::EnableNotifications,
                            },
                        });
                        effects.push(BleEffect::EnableNotifications);
                        self.state = BleState::WaitingForNotifications;
                    }
                    BleState::WaitingForNotifications => {
                        // 通知已启用
                        effects.push(BleEffect::OperationEvent {
                            event: BleOperationEvent::StepChange {
                                step: BleOtaStep::EnterOtaMode,
                            },
                        });
                        // 发送进入 OTA 模式命令
                        let cmd = vec![0x01]; // 示例命令
                        effects.push(BleEffect::WriteCharacteristic { data: cmd });
                        self.state = BleState::WaitingForOtaMode;
                    }
                    BleState::WaitingForOtaMode => {
                        // 进入 OTA 模式确认
                        if data.first() == Some(&0x02) {
                            effects.push(BleEffect::OperationEvent {
                                event: BleOperationEvent::StepChange {
                                    step: BleOtaStep::Transfer,
                                },
                            });
                            self.send_next_chunk(&mut effects);
                            self.state = BleState::Transferring;
                        }
                    }
                    BleState::Transferring => {
                        // 收到 ACK，发送下一块
                        if data.first() == Some(&0x03) {
                            if self.offset >= self.firmware_data.len() {
                                // 传输完成，进入验证
                                effects.push(BleEffect::OperationEvent {
                                    event: BleOperationEvent::StepChange {
                                        step: BleOtaStep::Verify,
                                    },
                                });
                                let crc = crc32::crc32(&self.firmware_data);
                                let cmd = vec![0x04, (crc >> 24) as u8, (crc >> 16) as u8, (crc >> 8) as u8, crc as u8];
                                effects.push(BleEffect::WriteCharacteristic { data: cmd });
                                self.state = BleState::WaitingForVerify;
                            } else {
                                self.send_next_chunk(&mut effects);
                            }
                        }
                    }
                    BleState::WaitingForVerify => {
                        // CRC 验证结果
                        if data.first() == Some(&0x05) {
                            effects.push(BleEffect::OperationEvent {
                                event: BleOperationEvent::StepChange {
                                    step: BleOtaStep::Activate,
                                },
                            });
                            let cmd = vec![0x06]; // 激活命令
                            effects.push(BleEffect::WriteCharacteristic { data: cmd });
                            self.state = BleState::WaitingForActivate;
                        }
                    }
                    BleState::WaitingForActivate => {
                        // 激活完成
                        if data.first() == Some(&0x07) {
                            effects.push(BleEffect::OperationEvent {
                                event: BleOperationEvent::StepChange {
                                    step: BleOtaStep::Done,
                                },
                            });
                            effects.push(BleEffect::Finished {
                                success: true,
                                error: None,
                                bytes_written: self.firmware_data.len() as u64,
                            });
                            self.state = BleState::Finished;
                        }
                    }
                    _ => {}
                }
            }

            BleEvent::WriteCompleted => {
                // 写入完成，等待通知响应
            }

            BleEvent::Disconnected => {
                if !matches!(self.state, BleState::Idle | BleState::Finished) {
                    effects.push(BleEffect::OperationEvent {
                        event: BleOperationEvent::Log {
                            level: "error".to_string(),
                            message: "设备已断开".to_string(),
                        },
                    });
                    effects.push(BleEffect::Finished {
                        success: false,
                        error: Some("Disconnected".to_string()),
                        bytes_written: self.offset as u64,
                    });
                    self.state = BleState::Finished;
                }
            }

            BleEvent::Timeout => {
                if !matches!(self.state, BleState::Idle | BleState::Finished) {
                    effects.push(BleEffect::OperationEvent {
                        event: BleOperationEvent::Log {
                            level: "error".to_string(),
                            message: "操作超时".to_string(),
                        },
                    });
                    effects.push(BleEffect::Finished {
                        success: false,
                        error: Some("Timeout".to_string()),
                        bytes_written: self.offset as u64,
                    });
                    self.state = BleState::Finished;
                }
            }

            BleEvent::CancelRequested => {
                if !matches!(self.state, BleState::Idle | BleState::Finished) {
                    effects.push(BleEffect::OperationEvent {
                        event: BleOperationEvent::Log {
                            level: "info".to_string(),
                            message: "用户取消".to_string(),
                        },
                    });
                    effects.push(BleEffect::Finished {
                        success: false,
                        error: Some("Cancelled".to_string()),
                        bytes_written: self.offset as u64,
                    });
                    self.state = BleState::Finished;
                }
            }
        }

        effects
    }

    fn send_next_chunk(&mut self, effects: &mut Vec<BleEffect>) {
        let end = std::cmp::min(self.offset + self.chunk_size, self.firmware_data.len());
        let chunk = self.firmware_data[self.offset..end].to_vec();

        // 添加数据头 [0x10, block_num]
        let block_num = (self.offset / self.chunk_size) as u16;
        let mut data = vec![0x10, (block_num >> 8) as u8, block_num as u8];
        data.extend(chunk);

        effects.push(BleEffect::WriteCharacteristic { data });
        effects.push(BleEffect::OperationEvent {
            event: BleOperationEvent::Progress {
                bytes_done: end as u64,
                bytes_total: self.firmware_data.len() as u64,
            },
        });

        self.offset = end;
    }
}

impl Default for BleOtaEngine {
    fn default() -> Self {
        Self::new()
    }
}
