use super::opcode::Opcode;

pub const HEADER_SIZE: usize = 7;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Packet {
    pub opcode: Opcode,
    pub address: u32,
    pub data: Vec<u8>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CodecError {
    TooShort,
    UnknownOpcode(u8),
    TruncatedData { declared: u16, available: usize },
}

impl core::fmt::Display for CodecError {
    fn fmt(&self, f: &mut core::fmt::Formatter<'_>) -> core::fmt::Result {
        match self {
            CodecError::TooShort => write!(f, "packet too short (need {} bytes)", HEADER_SIZE),
            CodecError::UnknownOpcode(b) => write!(f, "unknown opcode 0x{:02X}", b),
            CodecError::TruncatedData { declared, available } => {
                write!(f, "truncated data: declared={}, available={}", declared, available)
            }
        }
    }
}

pub fn encode(packet: &Packet) -> Vec<u8> {
    let data_on_wire = if packet.opcode.is_read_command() {
        0
    } else {
        packet.data.len()
    };
    let total = HEADER_SIZE + data_on_wire;
    let mut buf = Vec::with_capacity(total);

    buf.push(packet.opcode as u8);
    buf.extend_from_slice(&packet.address.to_le_bytes());
    buf.extend_from_slice(&(packet.data.len() as u16).to_le_bytes());
    if data_on_wire > 0 {
        buf.extend_from_slice(&packet.data);
    }
    buf
}

pub fn decode(input: &[u8]) -> Result<(Packet, usize), CodecError> {
    if input.len() < HEADER_SIZE {
        return Err(CodecError::TooShort);
    }

    let opcode = Opcode::try_from(input[0]).map_err(CodecError::UnknownOpcode)?;
    let address = u32::from_le_bytes([input[1], input[2], input[3], input[4]]);
    let declared_len = u16::from_le_bytes([input[5], input[6]]) as usize;

    let data_on_wire = if opcode.is_read_command() {
        0
    } else {
        declared_len
    };

    if input.len() < HEADER_SIZE + data_on_wire {
        return Err(CodecError::TruncatedData {
            declared: declared_len as u16,
            available: input.len() - HEADER_SIZE,
        });
    }

    let data = input[HEADER_SIZE..HEADER_SIZE + data_on_wire].to_vec();
    let consumed = HEADER_SIZE + data_on_wire;
    Ok((Packet { opcode, address, data }, consumed))
}

pub fn encode_handshake(s: &str) -> Vec<u8> {
    s.as_bytes().to_vec()
}
