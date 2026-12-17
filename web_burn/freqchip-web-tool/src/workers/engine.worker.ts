/// <reference lib="webworker" />
import type { EngineEvent, EngineEffect } from '../contracts';

let wasmEngine: any = null;

self.onmessage = async (event: MessageEvent<EngineEvent>) => {
  const evt = event.data;

  if (!wasmEngine) {
    try {
      const wasm = await import('../wasm/pkg/freqchip_engine');
      wasmEngine = new wasm.WasmEngine();
    } catch {
      const effect: EngineEffect = {
        type: 'OperationEvent',
        sessionId: 'system',
        event: { kind: 'Log', level: 'warn', message: 'WASM 模块未加载，引擎运行在 stub 模式' },
      };
      self.postMessage(effect);
    }
  }

  if (evt.type === 'Start') {
    const effect: EngineEffect = {
      type: 'OperationEvent',
      sessionId: evt.sessionId,
      event: { kind: 'Log', level: 'info', message: `引擎已启动 (v${wasmEngine?.version() ?? 'stub'})` },
    };
    self.postMessage(effect);
  }
};
