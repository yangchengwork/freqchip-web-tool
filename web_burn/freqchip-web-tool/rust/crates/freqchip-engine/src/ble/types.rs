use serde::{Deserialize, Serialize};

/// BLE OTA 配置
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BleOtaConfig {
    /// 服务 UUID
    pub service_uuid: String,
    /// 数据特征 UUID
    pub data_char_uuid: String,
    /// 控制特征 UUID
    pub control_char_uuid: String,
    /// MTU 大小
    pub mtu: u16,
    /// 超时时间（毫秒）
    pub timeout_ms: u64,
}

/// BLE OTA 事件（从 Transport 到 Engine）
#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum BleEvent {
    /// 开始 OTA
    Start {
        config: BleOtaConfig,
        #[serde(with = "serde_bytes")]
        firmware_data: Vec<u8>,
    },
    /// 收到通知数据
    Notification {
        #[serde(with = "serde_bytes")]
        data: Vec<u8>,
    },
    /// 写入完成
    WriteCompleted,
    /// 连接成功
    Connected,
    /// 已断开
    Disconnected,
    /// 超时
    Timeout,
    /// 取消请求
    CancelRequested,
}

/// BLE OTA 效果（从 Engine 到 Transport）
#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum BleEffect {
    /// 写入数据到特征
    WriteCharacteristic {
        #[serde(with = "serde_bytes")]
        data: Vec<u8>,
    },
    /// 启用通知
    EnableNotifications,
    /// 操作事件
    OperationEvent {
        event: BleOperationEvent,
    },
    /// 完成
    Finished {
        success: bool,
        error: Option<String>,
        bytes_written: u64,
    },
}

/// BLE 操作事件
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind")]
pub enum BleOperationEvent {
    /// 步骤变化
    StepChange { step: BleOtaStep },
    /// 进度更新
    Progress { bytes_done: u64, bytes_total: u64 },
    /// 日志
    Log { level: String, message: String },
}

/// BLE OTA 步骤
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum BleOtaStep {
    /// 连接设备
    Connect,
    /// 发现服务
    DiscoverServices,
    /// 启用通知
    EnableNotifications,
    /// 进入 OTA 模式
    EnterOtaMode,
    /// 传输数据
    Transfer,
    /// 验证
    Verify,
    /// 激活
    Activate,
    /// 完成
    Done,
}
