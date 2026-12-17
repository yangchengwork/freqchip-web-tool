pub mod protocol;
pub mod crc32;
pub mod hex;
pub mod resource;
pub mod effects;
pub mod types;

use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct WasmEngine;

#[wasm_bindgen]
impl WasmEngine {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        WasmEngine
    }

    pub fn version(&self) -> String {
        env!("CARGO_PKG_VERSION").to_string()
    }
}
