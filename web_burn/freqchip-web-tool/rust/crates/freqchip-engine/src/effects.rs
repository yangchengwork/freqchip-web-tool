use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum EngineEvent {
    Start {
        session_id: String,
        config: BurnStartConfig,
    },
    RxBytes {
        session_id: String,
        request_id: u32,
        #[serde(with = "serde_bytes")]
        bytes: Vec<u8>,
    },
    WriteCompleted {
        session_id: String,
        request_id: u32,
    },
    Reconfigured {
        session_id: String,
        request_id: u32,
    },
    DeadlineFired {
        session_id: String,
        timer_id: u32,
    },
    Disconnected {
        session_id: String,
    },
    CancelRequested {
        session_id: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum EngineEffect {
    TransportWrite {
        session_id: String,
        request_id: u32,
        #[serde(with = "serde_bytes")]
        bytes: Vec<u8>,
    },
    ReconfigureSerial {
        session_id: String,
        request_id: u32,
        baud_rate: u32,
    },
    CloseTransport {
        session_id: String,
    },
    ArmTimer {
        session_id: String,
        timer_id: u32,
        delay_ms: u64,
    },
    CancelTimer {
        session_id: String,
        timer_id: u32,
    },
    OperationEvent {
        session_id: String,
        event: OperationEvent,
    },
    Finished {
        session_id: String,
        result: BurnResult,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind")]
pub enum OperationEvent {
    StepChange { step: BurnStep },
    Progress { bytes_done: u64, bytes_total: u64 },
    Log { level: LogLevel, message: String },
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum LogLevel {
    #[serde(rename = "info")]
    Info,
    #[serde(rename = "warn")]
    Warn,
    #[serde(rename = "error")]
    Error,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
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
pub struct BurnResult {
    pub success: bool,
    pub error: Option<String>,
    pub duration_ms: u64,
    pub bytes_written: u64,
    pub crc_match: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BurnStartConfig {
    pub chip_id: String,
    pub baud_rate: u32,
    pub firmware_start_address: u32,
    pub chip_erase: bool,
    pub erase_length: u32,
    pub auto_restart: bool,
    pub ramcode: super::resource::package::RamcodeData,
}
