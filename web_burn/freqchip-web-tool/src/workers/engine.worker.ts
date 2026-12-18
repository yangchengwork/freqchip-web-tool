/// <reference lib="webworker" />
import type { EngineEvent, EngineEffect } from '../contracts';
import { toWasmEvent, fromWasmEffects } from './wasmPayload';

let wasmEngine: any = null;
const timers = new Map<number, number>();

async function initEngine() {
  if (wasmEngine) return;
  try {
    const wasm = await import('../wasm/pkg/freqchip_engine');
    wasmEngine = new wasm.WasmEngine();
    console.log('[Worker] WASM engine loaded, version:', wasmEngine.version());
  } catch (err) {
    console.error('[Worker] Failed to load WASM engine:', err);
  }
}

function handleEffect(effect: EngineEffect) {
  switch (effect.type) {
    case 'ArmTimer': {
      const timerId = setTimeout(() => {
        timers.delete(effect.timer_id);
        const deadlineEvent: EngineEvent = {
          type: 'DeadlineFired',
          timer_id: effect.timer_id,
        };
        self.postMessage({ type: 'effect', effect: deadlineEvent });
      }, effect.delay_ms);
      timers.set(effect.timer_id, timerId);
      break;
    }
    case 'CancelTimer': {
      const timerId = timers.get(effect.timer_id);
      if (timerId !== undefined) {
        clearTimeout(timerId);
        timers.delete(effect.timer_id);
      }
      break;
    }
    default:
      // Forward other effects to main thread
      self.postMessage({ type: 'effect', effect });
  }
}

self.onmessage = async (event: MessageEvent<{ type: string; event?: EngineEvent }>) => {
  const msg = event.data;

  if (msg.type === 'init') {
    await initEngine();
    self.postMessage({ type: 'ready' });
    return;
  }

  if (msg.type === 'event' && msg.event) {
    if (!wasmEngine) {
      console.error('[Worker] Engine not initialized');
      return;
    }

    const rawEffects = wasmEngine.handle_event(toWasmEvent(msg.event))

    // Convert bytes back to Uint8Array and handle effects
    for (const effect of fromWasmEffects(rawEffects)) {
      handleEffect(effect)
    }
  }
};

// Signal that worker is ready
self.postMessage({ type: 'worker-ready' });
