#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HexRecord {
    pub address: u32,
    pub data: Vec<u8>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum HexParseError {
    EmptyInput,
    InvalidStartCode { line: usize },
    InvalidHex { line: usize },
    ChecksumMismatch { line: usize, expected: u8, computed: u8 },
    MissingEof,
    AddressOverflow { line: usize },
    OverlappingRecords { line: usize },
    UnsupportedRecordType { line: usize, record_type: u8 },
}

impl core::fmt::Display for HexParseError {
    fn fmt(&self, f: &mut core::fmt::Formatter<'_>) -> core::fmt::Result {
        match self {
            HexParseError::EmptyInput => write!(f, "empty input"),
            HexParseError::InvalidStartCode { line } => write!(f, "line {}: invalid start code", line),
            HexParseError::InvalidHex { line } => write!(f, "line {}: invalid hex digit", line),
            HexParseError::ChecksumMismatch { line, expected, computed } => {
                write!(f, "line {}: checksum mismatch (expected 0x{:02X}, computed 0x{:02X})", line, expected, computed)
            }
            HexParseError::MissingEof => write!(f, "missing EOF record"),
            HexParseError::AddressOverflow { line } => write!(f, "line {}: address overflow", line),
            HexParseError::OverlappingRecords { line } => write!(f, "line {}: overlapping data records", line),
            HexParseError::UnsupportedRecordType { line, record_type } => {
                write!(f, "line {}: unsupported record type 0x{:02X}", line, record_type)
            }
        }
    }
}

fn parse_hex_byte(s: &[u8], pos: usize) -> Result<u8, usize> {
    let hi = hex_digit(s[pos]).ok_or(pos)?;
    let lo = hex_digit(s[pos + 1]).ok_or(pos)?;
    Ok((hi << 4) | lo)
}

fn hex_digit(c: u8) -> Option<u8> {
    match c {
        b'0'..=b'9' => Some(c - b'0'),
        b'A'..=b'F' => Some(c - b'A' + 10),
        b'a'..=b'f' => Some(c - b'a' + 10),
        _ => None,
    }
}

pub fn parse(input: &str) -> Result<Vec<HexRecord>, HexParseError> {
    let input = input.trim();
    if input.is_empty() {
        return Err(HexParseError::EmptyInput);
    }

    let mut records = Vec::new();
    let mut base_address: u32 = 0;
    let mut eof_seen = false;

    for (line_idx, raw_line) in input.lines().enumerate() {
        let line = raw_line.trim();
        if line.is_empty() {
            continue;
        }

        let line_num = line_idx + 1;
        let bytes = line.as_bytes();

        if bytes[0] != b':' {
            return Err(HexParseError::InvalidStartCode { line: line_num });
        }

        if bytes.len() < 11 {
            return Err(HexParseError::InvalidHex { line: line_num });
        }

        let byte_count = parse_hex_byte(bytes, 1).map_err(|_| HexParseError::InvalidHex { line: line_num })? as usize;
        let address = u16::from_be_bytes([
            parse_hex_byte(bytes, 3).map_err(|_| HexParseError::InvalidHex { line: line_num })?,
            parse_hex_byte(bytes, 5).map_err(|_| HexParseError::InvalidHex { line: line_num })?,
        ]) as u32;
        let record_type = parse_hex_byte(bytes, 7).map_err(|_| HexParseError::InvalidHex { line: line_num })?;

        let checksum_pos = 9 + byte_count * 2;
        let expected_total = checksum_pos + 2;
        if bytes.len() < expected_total {
            return Err(HexParseError::InvalidHex { line: line_num });
        }

        let mut checksum_sum: u8 = 0;
        for i in (1..checksum_pos).step_by(2) {
            checksum_sum = checksum_sum.wrapping_add(
                parse_hex_byte(bytes, i).map_err(|_| HexParseError::InvalidHex { line: line_num })?
            );
        }
        let file_checksum = parse_hex_byte(bytes, checksum_pos)
            .map_err(|_| HexParseError::InvalidHex { line: line_num })?;
        let computed_checksum = (0u8.wrapping_sub(checksum_sum)) & 0xFF;

        if file_checksum != computed_checksum {
            return Err(HexParseError::ChecksumMismatch {
                line: line_num,
                expected: file_checksum,
                computed: computed_checksum,
            });
        }

        match record_type {
            0x00 => {
                let mut data = Vec::with_capacity(byte_count);
                for i in 0..byte_count {
                    let b = parse_hex_byte(bytes, 9 + i * 2)
                        .map_err(|_| HexParseError::InvalidHex { line: line_num })?;
                    data.push(b);
                }
                let absolute_address = base_address
                    .checked_add(address)
                    .ok_or(HexParseError::AddressOverflow { line: line_num })?;
                records.push(HexRecord {
                    address: absolute_address,
                    data,
                });
            }
            0x01 => {
                eof_seen = true;
                break;
            }
            0x02 => {
                let mut data = Vec::with_capacity(byte_count);
                for i in 0..byte_count {
                    let b = parse_hex_byte(bytes, 9 + i * 2)
                        .map_err(|_| HexParseError::InvalidHex { line: line_num })?;
                    data.push(b);
                }
                if data.len() == 2 {
                    base_address = (u16::from_be_bytes([data[0], data[1]]) as u32) << 4;
                }
            }
            0x04 => {
                let mut data = Vec::with_capacity(byte_count);
                for i in 0..byte_count {
                    let b = parse_hex_byte(bytes, 9 + i * 2)
                        .map_err(|_| HexParseError::InvalidHex { line: line_num })?;
                    data.push(b);
                }
                if data.len() == 2 {
                    base_address = (u16::from_be_bytes([data[0], data[1]]) as u32) << 16;
                }
            }
            0x05 => {
                // Start linear address — treated as metadata, not used for burning
            }
            other => {
                return Err(HexParseError::UnsupportedRecordType {
                    line: line_num,
                    record_type: other,
                });
            }
        }
    }

    if !eof_seen {
        return Err(HexParseError::MissingEof);
    }

    Ok(records)
}

pub fn validate_no_overlaps(records: &[HexRecord]) -> Result<(), HexParseError> {
    for i in 1..records.len() {
        let prev_end = records[i - 1].address + records[i - 1].data.len() as u32;
        if prev_end > records[i].address {
            return Err(HexParseError::OverlappingRecords { line: i + 1 });
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_minimal_hex() {
        let input = ":03000000020000FB\n:00000001FF\n";
        let records = parse(input).unwrap();
        assert_eq!(records.len(), 1);
        assert_eq!(records[0].address, 0);
        assert_eq!(records[0].data, vec![0x02, 0x00, 0x00]);
    }

    #[test]
    fn test_extended_linear_address() {
        let input = ":020000040800F2\n:04000000DEADBEEFC4\n:00000001FF\n";
        let records = parse(input).unwrap();
        assert_eq!(records.len(), 1);
        assert_eq!(records[0].address, 0x0800_0000);
        assert_eq!(records[0].data, vec![0xDE, 0xAD, 0xBE, 0xEF]);
    }

    #[test]
    fn test_checksum_error() {
        let input = ":03000000020000FC\n:00000001FF\n";
        assert!(matches!(parse(input), Err(HexParseError::ChecksumMismatch { .. })));
    }

    #[test]
    fn test_missing_eof() {
        let input = ":03000000020000FB\n";
        assert!(matches!(parse(input), Err(HexParseError::MissingEof)));
    }

    #[test]
    fn test_empty_input() {
        assert!(matches!(parse(""), Err(HexParseError::EmptyInput)));
    }

    #[test]
    fn test_overlap_detection() {
        let records = vec![
            HexRecord { address: 0, data: vec![0xAA, 0xBB, 0xCC] },
            HexRecord { address: 2, data: vec![0xDD] },
        ];
        assert!(matches!(validate_no_overlaps(&records), Err(HexParseError::OverlappingRecords { .. })));
    }

    #[test]
    fn test_no_overlap_adjacent() {
        let records = vec![
            HexRecord { address: 0, data: vec![0xAA, 0xBB] },
            HexRecord { address: 2, data: vec![0xCC] },
        ];
        assert!(validate_no_overlaps(&records).is_ok());
    }

    #[test]
    fn test_extended_segment_address() {
        let input = ":020000021000EC\n:02000000ABCD86\n:00000001FF\n";
        let records = parse(input).unwrap();
        assert_eq!(records[0].address, 0x10000);
    }
}
