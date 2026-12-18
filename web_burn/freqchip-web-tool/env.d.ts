/// <reference types="vite/client" />
/// <reference types="@types/w3c-web-serial" />
/// <reference types="vite-plugin-pwa/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<{}, {}, any>
  export default component
}

declare module '*/wasm/pkg/freqchip_engine' {
  export class WasmEngine {
    constructor();
    version(): string;
    handle_event(event: unknown): unknown[];
  }
}
