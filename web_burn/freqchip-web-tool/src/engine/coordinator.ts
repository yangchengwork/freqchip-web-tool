import type { EngineEvent, EngineEffect, BurnConfig, OperationEvent, BurnStep } from '../contracts';
import { EngineBridge } from '../engine/bridge';
import { WebSerialTransport, type PortInfo } from '../transport/serial';

export type OperationStatus = 'idle' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface OperationCallbacks {
  onStepChange?: (step: BurnStep) => void;
  onProgress?: (bytesDone: number, bytesTotal: number) => void;
  onLog?: (level: string, message: string) => void;
  onFinished?: (success: boolean, error?: string) => void;
}

export class OperationCoordinator {
  private bridge: EngineBridge;
  private transport: WebSerialTransport;
  private callbacks: OperationCallbacks = {};
  private status: OperationStatus = 'idle';

  constructor() {
    this.bridge = new EngineBridge();
    this.transport = new WebSerialTransport();

    this.bridge.onEffect((effect) => this.handleEffect(effect));
  }

  async init(): Promise<void> {
    await this.bridge.waitForReady();
  }

  getTransport(): WebSerialTransport {
    return this.transport;
  }

  async requestPort(): Promise<PortInfo> {
    return this.transport.requestPort();
  }

  hasPort(): boolean {
    return this.transport.hasSelectedPort();
  }

  disconnectPort(): void {
    this.transport.disconnect();
  }

  setCallbacks(callbacks: OperationCallbacks): void {
    this.callbacks = callbacks;
  }

  getStatus(): OperationStatus {
    return this.status;
  }

  async startBurn(config: BurnConfig, firmwareData: Uint8Array): Promise<void> {
    if (this.status === 'running') {
      throw new Error('Operation already running');
    }

    if (!this.transport.hasSelectedPort()) {
      throw new Error('请先选择串口');
    }

    this.status = 'running';

    // Open the pre-selected serial port at initial baud rate (115200 for handshake)
    await this.transport.open(115200);

    // Start reading from serial
    this.transport.startReading((bytes) => {
      const event: EngineEvent = { type: 'RxBytes', bytes };
      this.bridge.sendEvent(event);
    });

    // Send start event to engine
    const startEvent: EngineEvent = {
      type: 'Start',
      config,
      firmware_data: firmwareData,
    };
    this.bridge.sendEvent(startEvent);
  }

  cancel(): void {
    if (this.status === 'running') {
      const event: EngineEvent = { type: 'CancelRequested' };
      this.bridge.sendEvent(event);
    }
  }

  private async handleEffect(effect: EngineEffect): Promise<void> {
    switch (effect.type) {
      case 'TransportWrite':
        try {
          await this.transport.write(effect.bytes);
          const event: EngineEvent = { type: 'WriteCompleted' };
          this.bridge.sendEvent(event);
        } catch (err) {
          console.error('[Coordinator] Write error:', err);
          const event: EngineEvent = { type: 'Disconnected' };
          this.bridge.sendEvent(event);
        }
        break;

      case 'ReconfigureSerial':
        try {
          await this.transport.reconfigure(effect.baud_rate);
          const event: EngineEvent = { type: 'Reconfigured' };
          this.bridge.sendEvent(event);
        } catch (err) {
          console.error('[Coordinator] Reconfigure error:', err);
          const event: EngineEvent = { type: 'Disconnected' };
          this.bridge.sendEvent(event);
        }
        break;

      case 'CloseTransport':
        await this.transport.close();
        break;

      case 'OperationEvent':
        this.handleOperationEvent(effect.event);
        break;

      case 'Finished':
        this.status = effect.success ? 'completed' : 'failed';
        await this.transport.close();
        this.callbacks.onFinished?.(effect.success, effect.error);
        break;
    }
  }

  private handleOperationEvent(event: OperationEvent): void {
    switch (event.kind) {
      case 'StepChange':
        this.callbacks.onStepChange?.(event.step);
        break;
      case 'Progress':
        this.callbacks.onProgress?.(event.bytes_done, event.bytes_total);
        break;
      case 'Log':
        this.callbacks.onLog?.(event.level, event.message);
        break;
    }
  }

  terminate(): void {
    this.bridge.terminate();
    this.transport.close();
  }
}
