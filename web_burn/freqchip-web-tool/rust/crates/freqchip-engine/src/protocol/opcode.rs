#[repr(u8)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Opcode {
    GetType = 0x00,
    SendType = 0x01,
    Write = 0x02,
    WriteAck = 0x03,
    WriteRam = 0x04,
    WriteRamAck = 0x05,
    ReadEnable = 0x06,
    ReadEnableAck = 0x07,
    Read = 0x08,
    ReadAck = 0x09,
    ReadRam = 0x0A,
    ReadRamAck = 0x0B,
    BlockErase = 0x0C,
    BlockEraseAck = 0x0D,
    ChipErase = 0x0E,
    ChipEraseAck = 0x0F,
    Disconnect = 0x10,
    DisconnectAck = 0x11,
    ChangeBaudrate = 0x12,
    ChangeBaudrateAck = 0x13,
    DeviceError = 0x14,
    ExecuteCode = 0x15,
    BootRam = 0x16,
    ExecuteCodeEnd = 0x17,
    BootRamAck = 0x18,
    CalcCrc32 = 0x19,
    CalcCrc32Ack = 0x1A,
    CalcCrc32M3 = 0x21,
    CalcCrc32M3Ack = 0x22,
}

impl TryFrom<u8> for Opcode {
    type Error = u8;

    fn try_from(value: u8) -> Result<Self, Self::Error> {
        match value {
            0x00 => Ok(Opcode::GetType),
            0x01 => Ok(Opcode::SendType),
            0x02 => Ok(Opcode::Write),
            0x03 => Ok(Opcode::WriteAck),
            0x04 => Ok(Opcode::WriteRam),
            0x05 => Ok(Opcode::WriteRamAck),
            0x06 => Ok(Opcode::ReadEnable),
            0x07 => Ok(Opcode::ReadEnableAck),
            0x08 => Ok(Opcode::Read),
            0x09 => Ok(Opcode::ReadAck),
            0x0A => Ok(Opcode::ReadRam),
            0x0B => Ok(Opcode::ReadRamAck),
            0x0C => Ok(Opcode::BlockErase),
            0x0D => Ok(Opcode::BlockEraseAck),
            0x0E => Ok(Opcode::ChipErase),
            0x0F => Ok(Opcode::ChipEraseAck),
            0x10 => Ok(Opcode::Disconnect),
            0x11 => Ok(Opcode::DisconnectAck),
            0x12 => Ok(Opcode::ChangeBaudrate),
            0x13 => Ok(Opcode::ChangeBaudrateAck),
            0x14 => Ok(Opcode::DeviceError),
            0x15 => Ok(Opcode::ExecuteCode),
            0x16 => Ok(Opcode::BootRam),
            0x17 => Ok(Opcode::ExecuteCodeEnd),
            0x18 => Ok(Opcode::BootRamAck),
            0x19 => Ok(Opcode::CalcCrc32),
            0x1A => Ok(Opcode::CalcCrc32Ack),
            0x21 => Ok(Opcode::CalcCrc32M3),
            0x22 => Ok(Opcode::CalcCrc32M3Ack),
            other => Err(other),
        }
    }
}

impl Opcode {
    pub fn is_read_command(self) -> bool {
        matches!(self, Opcode::Read | Opcode::ReadRam)
    }
}
