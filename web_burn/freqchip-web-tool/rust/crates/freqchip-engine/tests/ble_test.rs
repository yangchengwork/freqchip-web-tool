use freqchip_engine::ble::{BleOtaEngine, BleEvent, BleEffect, BleOtaConfig, BleOtaStep, BleOperationEvent};

fn make_test_config() -> BleOtaConfig {
    BleOtaConfig {
        service_uuid: "0000ff00-0000-1000-8000-00805f9b34fb".to_string(),
        data_char_uuid: "0000ff01-0000-1000-8000-00805f9b34fb".to_string(),
        control_char_uuid: "0000ff02-0000-1000-8000-00805f9b34fb".to_string(),
        mtu: 247,
        timeout_ms: 10000,
    }
}

#[test]
fn test_ble_start() {
    let mut engine = BleOtaEngine::new();
    let config = make_test_config();
    let firmware = vec![0xAA; 100];

    let effects = engine.handle_event(BleEvent::Start {
        config,
        firmware_data: firmware,
    });

    assert!(effects.iter().any(|e| matches!(e, BleEffect::OperationEvent {
        event: BleOperationEvent::StepChange { step: BleOtaStep::Connect }
    })));
}

#[test]
fn test_ble_connect() {
    let mut engine = BleOtaEngine::new();
    let config = make_test_config();
    let firmware = vec![0xAA; 100];

    engine.handle_event(BleEvent::Start {
        config,
        firmware_data: firmware,
    });

    let effects = engine.handle_event(BleEvent::Connected);

    assert!(effects.iter().any(|e| matches!(e, BleEffect::OperationEvent {
        event: BleOperationEvent::StepChange { step: BleOtaStep::DiscoverServices }
    })));
}

#[test]
fn test_ble_full_flow() {
    let mut engine = BleOtaEngine::new();
    let config = make_test_config();
    let firmware = vec![0xAA; 500];

    // Start
    engine.handle_event(BleEvent::Start {
        config,
        firmware_data: firmware.clone(),
    });

    // Connected
    engine.handle_event(BleEvent::Connected);

    // Services discovered (notification triggers next step)
    let effects = engine.handle_event(BleEvent::Notification { data: vec![] });
    assert!(effects.iter().any(|e| matches!(e, BleEffect::EnableNotifications)));

    // Notifications enabled (another notification)
    let effects = engine.handle_event(BleEvent::Notification { data: vec![] });
    assert!(effects.iter().any(|e| matches!(e, BleEffect::WriteCharacteristic { .. })));

    // Enter OTA mode confirmed
    let effects = engine.handle_event(BleEvent::Notification { data: vec![0x02] });
    assert!(effects.iter().any(|e| matches!(e, BleEffect::OperationEvent {
        event: BleOperationEvent::StepChange { step: BleOtaStep::Transfer }
    })));

    // Transfer chunks (simulate ACKs)
    let mut transfer_complete = false;
    for _ in 0..10 {
        let effects = engine.handle_event(BleEvent::Notification { data: vec![0x03] });
        if effects.iter().any(|e| matches!(e, BleEffect::OperationEvent {
            event: BleOperationEvent::StepChange { step: BleOtaStep::Verify }
        })) {
            transfer_complete = true;
            break;
        }
    }
    assert!(transfer_complete, "Transfer should complete");

    // Verify CRC
    let effects = engine.handle_event(BleEvent::Notification { data: vec![0x05] });
    assert!(effects.iter().any(|e| matches!(e, BleEffect::OperationEvent {
        event: BleOperationEvent::StepChange { step: BleOtaStep::Activate }
    })));

    // Activate
    let effects = engine.handle_event(BleEvent::Notification { data: vec![0x07] });
    assert!(effects.iter().any(|e| matches!(e, BleEffect::Finished { success: true, .. })));
}

#[test]
fn test_ble_disconnect() {
    let mut engine = BleOtaEngine::new();
    let config = make_test_config();
    let firmware = vec![0xAA; 100];

    engine.handle_event(BleEvent::Start {
        config,
        firmware_data: firmware,
    });

    let effects = engine.handle_event(BleEvent::Disconnected);

    assert!(effects.iter().any(|e| matches!(e, BleEffect::Finished {
        success: false,
        error: Some(ref err),
        ..
    } if err == "Disconnected")));
}

#[test]
fn test_ble_timeout() {
    let mut engine = BleOtaEngine::new();
    let config = make_test_config();
    let firmware = vec![0xAA; 100];

    engine.handle_event(BleEvent::Start {
        config,
        firmware_data: firmware,
    });

    let effects = engine.handle_event(BleEvent::Timeout);

    assert!(effects.iter().any(|e| matches!(e, BleEffect::Finished {
        success: false,
        error: Some(ref err),
        ..
    } if err == "Timeout")));
}

#[test]
fn test_ble_cancel() {
    let mut engine = BleOtaEngine::new();
    let config = make_test_config();
    let firmware = vec![0xAA; 100];

    engine.handle_event(BleEvent::Start {
        config,
        firmware_data: firmware,
    });

    let effects = engine.handle_event(BleEvent::CancelRequested);

    assert!(effects.iter().any(|e| matches!(e, BleEffect::Finished {
        success: false,
        error: Some(ref err),
        ..
    } if err == "Cancelled")));
}

#[test]
fn test_ble_already_running() {
    let mut engine = BleOtaEngine::new();
    let config = make_test_config();
    let firmware = vec![0xAA; 100];

    engine.handle_event(BleEvent::Start {
        config: config.clone(),
        firmware_data: firmware.clone(),
    });

    // Try to start again
    let effects = engine.handle_event(BleEvent::Start {
        config,
        firmware_data: firmware,
    });

    assert!(effects.iter().any(|e| matches!(e, BleEffect::Finished {
        success: false,
        error: Some(ref err),
        ..
    } if err == "Already running")));
}
