import type { EngineEvent, EngineEffect } from '../contracts';

export class EngineBridge {
  private worker: Worker;
  private effectListeners: Array<(effect: EngineEffect) => void> = [];
  private ready = false;
  private readyPromise: Promise<void>;
  private resolveReady: (() => void) | null = null;

  constructor() {
    this.readyPromise = new Promise((resolve) => {
      this.resolveReady = resolve;
    });

    this.worker = new Worker(
      new URL('../workers/engine.worker.ts', import.meta.url),
      { type: 'module' }
    );

    this.worker.onmessage = (event: MessageEvent<{ type: string; effect?: EngineEffect }>) => {
      const msg = event.data;

      if (msg.type === 'worker-ready') {
        // Worker script loaded, now init WASM
        this.worker.postMessage({ type: 'init' });
      } else if (msg.type === 'ready') {
        // WASM engine loaded
        this.ready = true;
        this.resolveReady?.();
      } else if (msg.type === 'effect' && msg.effect) {
        for (const listener of this.effectListeners) {
          listener(msg.effect);
        }
      }
    };
  }

  async waitForReady(): Promise<void> {
    return this.readyPromise;
  }

  sendEvent(event: EngineEvent): void {
    if (!this.ready) {
      console.warn('[EngineBridge] Engine not ready, event dropped');
      return;
    }

    this.worker.postMessage({ type: 'event', event });
  }

  onEffect(listener: (effect: EngineEffect) => void): () => void {
    this.effectListeners.push(listener);
    return () => {
      this.effectListeners = this.effectListeners.filter(l => l !== listener);
    };
  }

  terminate(): void {
    this.worker.terminate();
  }
}
