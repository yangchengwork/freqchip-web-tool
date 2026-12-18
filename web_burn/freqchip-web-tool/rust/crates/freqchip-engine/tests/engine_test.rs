use freqchip_engine::engine::{SerialEngine, EngineEvent, EngineEffect, BurnConfig, BurnStep, OperationEvent};
use freqchip_engine::resource::package::{RamcodeData, RamcodeEntry};
use freqchip_engine::protocol::opcode::Opcode;

fn make_test_ramcode() -> RamcodeData {
    RamcodeData {
        handshake: "freqchip".to_string(),
        bps_index: 11, // 921600
        max_packet_size: 256,
        flash_start_address: 0,
        flash_support_chip_erase: true,
        flash_unprotect: RamcodeEntry {
            bytes: vec![0x01, 0x02, 0x03, 0x04],
            download_address: 0x2000_0000,
            execution_address: 0x2000_0000,
            crc32: 0,
        },
        flash_protect: RamcodeEntry {
            bytes: vec![0x05, 0x06, 0x07, 0x08],
            download_address: 0x2000_1000,
            execution_address: 0x2000_1000,
            crc32: 0,
        },
        use_ramcode_crc32: false,
        crc32_ramcode: None,
        crc32_ramcode_load_size_address: 0,
        crc32_result_address: 0,
    }
}

fn make_test_config() -> BurnConfig {
    BurnConfig {
        chip_id: "FR303x".to_string(),
        baud_rate_index: 11,
        firmware_start_address: 0,
        chip_erase: false,
        erase_length: 0x1000,
        auto_restart: false,
        ramcode: make_test_ramcode(),
    }
}

fn make_response(opcode: Opcode, data: &[u8]) -> Vec<u8> {
    let mut resp = vec![opcode as u8, 0, 0, 0, 0];
    resp.extend_from_slice(&(data.len() as u16).to_le_bytes());
    resp.extend_from_slice(data);
    resp
}

#[test]
fn test_engine_start_and_handshake() {
    let mut engine = SerialEngine::new();
    let config = make_test_config();
    let firmware = vec![0xAA; 100];

    let effects = engine.handle_event(EngineEvent::Start {
        config,
        firmware_data: firmware,
    });

    // Should emit StepChange, Log, ArmTimer
    assert!(effects.iter().any(|e| matches!(e, EngineEffect::OperationEvent { event: OperationEvent::StepChange { step: BurnStep::Handshake } })));
    assert!(effects.iter().any(|e| matches!(e, EngineEffect::ArmTimer { .. })));
}

#[test]
fn test_engine_handshake_banner_received() {
    let mut engine = SerialEngine::new();
    let config = make_test_config();
    let firmware = vec![0xAA; 100];

    engine.handle_event(EngineEvent::Start {
        config,
        firmware_data: firmware,
    });

    // Simulate device sending "freqchip" banner
    let effects = engine.handle_event(EngineEvent::RxBytes { bytes: b"freqchip\r\n".to_vec() });

    // Should send handshake command
    assert!(effects.iter().any(|e| matches!(e, EngineEffect::TransportWrite { .. })));
}

#[test]
fn test_engine_full_flow_block_erase() {
    let mut engine = SerialEngine::new();
    let config = make_test_config();
    let firmware = vec![0xAA; 100];

    // Start
    engine.handle_event(EngineEvent::Start {
        config,
        firmware_data: firmware.clone(),
    });

    // Device sends handshake banner
    engine.handle_event(EngineEvent::RxBytes { bytes: b"freqchip\r\n".to_vec() });

    // Device sends "ok" after handshake
    engine.handle_event(EngineEvent::RxBytes { bytes: b"ok\r\n".to_vec() });

    // Device responds to GetType with storage status (0x01 at index 1 means normal)
    let storage_resp = vec![0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00];
    engine.handle_event(EngineEvent::RxBytes { bytes: storage_resp });

    // Device responds to ChangeBaudrate with ACK
    let baud_resp = make_response(Opcode::ChangeBaudrateAck, &[]);
    let effects = engine.handle_event(EngineEvent::RxBytes { bytes: baud_resp });

    // Should request reconfigure
    assert!(effects.iter().any(|e| matches!(e, EngineEffect::ReconfigureSerial { .. })));

    // Simulate reconfigure completed
    let effects = engine.handle_event(EngineEvent::Reconfigured);

    // Should start sending flash_unprotect RAM code
    assert!(effects.iter().any(|e| matches!(e, EngineEffect::TransportWrite { .. })));
    assert!(effects.iter().any(|e| matches!(e, EngineEffect::OperationEvent { event: OperationEvent::StepChange { step: BurnStep::FlashUnprotect } })));
}

#[test]
fn test_engine_cancel() {
    let mut engine = SerialEngine::new();
    let config = make_test_config();
    let firmware = vec![0xAA; 100];

    engine.handle_event(EngineEvent::Start {
        config,
        firmware_data: firmware,
    });

    let effects = engine.handle_event(EngineEvent::CancelRequested);

    assert!(effects.iter().any(|e| matches!(e, EngineEffect::CloseTransport)));
    assert!(effects.iter().any(|e| matches!(e, EngineEffect::Finished { success: false, .. })));
}

#[test]
fn test_engine_timeout() {
    let mut engine = SerialEngine::new();
    let config = make_test_config();
    let firmware = vec![0xAA; 100];

    engine.handle_event(EngineEvent::Start {
        config,
        firmware_data: firmware,
    });

    // Simulate timeout
    let effects = engine.handle_event(EngineEvent::DeadlineFired { timer_id: 1 });

    assert!(effects.iter().any(|e| matches!(e, EngineEffect::CloseTransport)));
    assert!(effects.iter().any(|e| matches!(e, EngineEffect::Finished { success: false, error: Some(ref err), .. } if err.contains("超时"))));
}

#[test]
fn test_engine_disconnect() {
    let mut engine = SerialEngine::new();
    let config = make_test_config();
    let firmware = vec![0xAA; 100];

    engine.handle_event(EngineEvent::Start {
        config,
        firmware_data: firmware,
    });

    let effects = engine.handle_event(EngineEvent::Disconnected);

    assert!(effects.iter().any(|e| matches!(e, EngineEffect::Finished { success: false, .. })));
}
