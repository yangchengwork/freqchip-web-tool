import type { EngineEvent, EngineEffect } from '../contracts';

export class EngineBridge {
  private worker: Worker;
  private effectListeners: Array<(effect: EngineEffect) => void> = [];

  constructor() {
    this.worker = new Worker(
      new URL('../workers/engine.worker.ts', import.meta.url),
      { type: 'module' }
    );
    this.worker.onmessage = (event: MessageEvent<EngineEffect>) => {
      for (const listener of this.effectListeners) {
        listener(event.data);
      }
    };
  }

  sendEvent(event: EngineEvent): void {
    const transferables: Transferable[] = [];
    if ('bytes' in event && event.bytes instanceof Uint8Array) {
      transferables.push(event.bytes.buffer);
    }
    this.worker.postMessage(event, transferables);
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
