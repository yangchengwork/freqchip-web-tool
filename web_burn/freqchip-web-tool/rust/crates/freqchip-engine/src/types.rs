use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChipInfo {
    pub id: String,
    pub name: String,
    pub chip_type: String,
}

pub const BAUD_RATE_TABLE: [u32; 14] = [
    1200, 2400, 4800, 9600, 14400, 19200,
    38400, 57600, 115200, 230400, 460800, 921600,
    1000000, 1500000,
];

pub fn baud_rate_from_index(index: u8) -> Option<u32> {
    BAUD_RATE_TABLE.get(index as usize).copied()
}
