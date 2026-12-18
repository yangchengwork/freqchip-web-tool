pub mod protocol;
pub mod crc32;
pub mod hex;
pub mod resource;
pub mod engine;
pub mod effects;
pub mod types;
pub mod ble;

use wasm_bindgen::prelude::*;
use engine::{SerialEngine, EngineEvent};

#[wasm_bindgen]
pub struct WasmEngine {
    inner: SerialEngine,
}

#[wasm_bindgen]
impl WasmEngine {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        WasmEngine {
            inner: SerialEngine::new(),
        }
    }

    pub fn version(&self) -> String {
        env!("CARGO_PKG_VERSION").to_string()
    }

    pub fn handle_event(&mut self, event_js: JsValue) -> JsValue {
        let event: EngineEvent = serde_wasm_bindgen::from_value(event_js).expect("Failed to deserialize event");
        let effects = self.inner.handle_event(event);
        serde_wasm_bindgen::to_value(&effects).expect("Failed to serialize effects")
    }
}

impl Default for WasmEngine {
    fn default() -> Self {
        Self::new()
    }
}
