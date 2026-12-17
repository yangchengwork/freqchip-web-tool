use freqchip_engine::protocol::codec::{encode, decode, Packet, HEADER_SIZE};
use freqchip_engine::protocol::opcode::Opcode;

#[test]
fn test_encode_write_packet() {
    let packet = Packet {
        opcode: Opcode::Write,
        address: 0x0000_0000,
        data: vec![0xDE, 0xAD, 0xBE, 0xEF],
    };
    let encoded = encode(&packet);
    assert_eq!(encoded, vec![0x02, 0x00, 0x00, 0x00, 0x00, 0x04, 0x00,
                              0xDE, 0xAD, 0xBE, 0xEF]);
}

#[test]
fn test_encode_write_ram() {
    let packet = Packet {
        opcode: Opcode::WriteRam,
        address: 0x2000_0000,
        data: vec![0x01, 0x02, 0x03],
    };
    let encoded = encode(&packet);
    assert_eq!(encoded[0], 0x04);
    assert_eq!(&encoded[1..5], &[0x00, 0x00, 0x00, 0x20]);
    assert_eq!(&encoded[5..7], &[0x03, 0x00]);
    assert_eq!(&encoded[7..], &[0x01, 0x02, 0x03]);
}

#[test]
fn test_encode_read_ram_no_data_on_wire() {
    let packet = Packet {
        opcode: Opcode::ReadRam,
        address: 0x2000_0000,
        data: vec![0x04, 0x00, 0x00, 0x00],
    };
    let encoded = encode(&packet);
    assert_eq!(encoded.len(), HEADER_SIZE);
    assert_eq!(encoded[0], 0x0A);
    assert_eq!(&encoded[5..7], &[0x04, 0x00]);
}

#[test]
fn test_encode_read_no_data_on_wire() {
    let packet = Packet {
        opcode: Opcode::Read,
        address: 0x0000_0000,
        data: vec![0x08, 0x00],
    };
    let encoded = encode(&packet);
    assert_eq!(encoded.len(), HEADER_SIZE);
    assert_eq!(encoded[0], 0x08);
}

#[test]
fn test_encode_block_erase() {
    let packet = Packet {
        opcode: Opcode::BlockErase,
        address: 0x0000_1000,
        data: vec![],
    };
    let encoded = encode(&packet);
    assert_eq!(encoded, vec![0x0C, 0x00, 0x10, 0x00, 0x00, 0x00, 0x00]);
}

#[test]
fn test_encode_chip_erase() {
    let packet = Packet {
        opcode: Opcode::ChipErase,
        address: 0,
        data: vec![],
    };
    let encoded = encode(&packet);
    assert_eq!(encoded, vec![0x0E, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
}

#[test]
fn test_encode_change_baudrate() {
    let packet = Packet {
        opcode: Opcode::ChangeBaudrate,
        address: 11,
        data: vec![],
    };
    let encoded = encode(&packet);
    assert_eq!(encoded, vec![0x12, 0x0B, 0x00, 0x00, 0x00, 0x00, 0x00]);
}

#[test]
fn test_encode_execute_code() {
    let packet = Packet {
        opcode: Opcode::ExecuteCode,
        address: 0x2000_0100,
        data: vec![],
    };
    let encoded = encode(&packet);
    assert_eq!(encoded[0], 0x15);
    assert_eq!(&encoded[1..5], &[0x00, 0x01, 0x00, 0x20]);
}

#[test]
fn test_encode_calc_crc32_m3() {
    let mut data = vec![0u8; 8];
    data[0..4].copy_from_slice(&1024u32.to_le_bytes());
    let packet = Packet {
        opcode: Opcode::CalcCrc32M3,
        address: 0x0000_0000,
        data,
    };
    let encoded = encode(&packet);
    assert_eq!(encoded[0], 0x21);
    assert_eq!(&encoded[5..7], &[0x08, 0x00]);
    assert_eq!(encoded.len(), HEADER_SIZE + 8);
}

#[test]
fn test_encode_disconnect() {
    let packet = Packet {
        opcode: Opcode::Disconnect,
        address: 3,
        data: vec![],
    };
    let encoded = encode(&packet);
    assert_eq!(encoded, vec![0x10, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00]);
}

#[test]
fn test_decode_write_ack() {
    let input = [0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
    let (packet, consumed) = decode(&input).unwrap();
    assert_eq!(consumed, 7);
    assert_eq!(packet.opcode, Opcode::WriteAck);
    assert_eq!(packet.address, 0);
    assert!(packet.data.is_empty());
}

#[test]
fn test_decode_read_ram_ack_with_data() {
    let mut input = vec![0x0B, 0x00, 0x00, 0x00, 0x20, 0x04, 0x00];
    input.extend_from_slice(&[0xAA, 0xBB, 0xCC, 0xDD]);
    let (packet, consumed) = decode(&input).unwrap();
    assert_eq!(consumed, 11);
    assert_eq!(packet.opcode, Opcode::ReadRamAck);
    assert_eq!(packet.data, vec![0xAA, 0xBB, 0xCC, 0xDD]);
}

#[test]
fn test_decode_too_short() {
    let input = [0x03, 0x00, 0x00];
    assert!(matches!(decode(&input), Err(freqchip_engine::protocol::codec::CodecError::TooShort)));
}

#[test]
fn test_decode_unknown_opcode() {
    let input = [0xFF, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
    assert!(matches!(decode(&input), Err(freqchip_engine::protocol::codec::CodecError::UnknownOpcode(0xFF))));
}

#[test]
fn test_roundtrip_all_opcodes() {
    for val in 0u8..=0x22 {
        if let Ok(opcode) = Opcode::try_from(val) {
            let packet = Packet {
                opcode,
                address: 0x12345678,
                data: if opcode.is_read_command() { vec![] } else { vec![0xAB, 0xCD] },
            };
            let encoded = encode(&packet);
            let (decoded, consumed) = decode(&encoded).unwrap();
            assert_eq!(consumed, encoded.len());
            assert_eq!(decoded.opcode, opcode);
            assert_eq!(decoded.address, 0x12345678);
        }
    }
}

#[test]
fn test_handshake_encode() {
    let bytes = freqchip_engine::protocol::codec::encode_handshake("freqchip");
    assert_eq!(bytes, b"freqchip");
}
