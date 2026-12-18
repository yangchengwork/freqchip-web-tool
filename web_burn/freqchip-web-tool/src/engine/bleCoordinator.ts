import type { BleEngineEvent, BleEffect, BleOtaConfig, BleOtaStep, BleOperationEvent } from '../contracts/ble';
import type { BleTransport } from '../transport/ble';

export type BleOperationStatus = 'idle' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface BleOperationCallbacks {
  onStepChange?: (step: BleOtaStep) => void;
  onProgress?: (bytesDone: number, bytesTotal: number) => void;
  onLog?: (level: string, message: string) => void;
  onFinished?: (success: boolean, error?: string) => void;
}

/**
 * BLE OTA 操作协调器
 * 
 * 注意：当前使用模拟引擎（TS 实现），因为 Rust BLE 引擎尚未集成到 WASM。
 * 真实实现需要：
 * 1. 在 Rust 中实现 BleOtaEngine 的 wasm_bindgen 绑定
 * 2. 在 Worker 中加载并驱动 BLE 引擎
 * 3. 此处改为通过 Worker 通信
 */
export class BleOperationCoordinator {
  private transport: BleTransport;
  private callbacks: BleOperationCallbacks = {};
  private status: BleOperationStatus = 'idle';
  private config: BleOtaConfig | null = null;
  private firmwareData: Uint8Array | null = null;

  // 模拟引擎状态
  private engineState: 'idle' | 'connecting' | 'transferring' | 'finished' = 'idle';
  private offset = 0;
  private chunkSize = 244;

  constructor(transport: BleTransport) {
    this.transport = transport;
  }

  setCallbacks(callbacks: BleOperationCallbacks): void {
    this.callbacks = callbacks;
  }

  getStatus(): BleOperationStatus {
    return this.status;
  }

  async startOta(config: BleOtaConfig, firmwareData: Uint8Array): Promise<void> {
    if (this.status === 'running') {
      throw new Error('Operation already running');
    }

    this.status = 'running';
    this.config = config;
    this.firmwareData = firmwareData;
    this.chunkSize = config.mtu - 3;
    this.offset = 0;

    // 设置 Transport 回调
    this.transport.onNotification((data) => this.handleNotification(data));
    this.transport.onDisconnected(() => this.handleDisconnected());

    // 开始连接
    this.emitEvent({ kind: 'StepChange', step: 'Connect' });
    this.emitLog('info', '开始 BLE OTA');

    try {
      await this.transport.connect();
      this.emitEvent({ kind: 'StepChange', step: 'DiscoverServices' });
      this.emitLog('info', '设备已连接，发现服务');

      // 模拟服务发现
      await new Promise(resolve => setTimeout(resolve, 100));

      this.emitEvent({ kind: 'StepChange', step: 'EnableNotifications' });
      await this.transport.enableNotifications();

      this.emitEvent({ kind: 'StepChange', step: 'EnterOtaMode' });
      await this.transport.writeCharacteristic(new Uint8Array([0x01]));

      this.engineState = 'transferring';
    } catch (err) {
      this.fail(`连接失败: ${err}`);
    }
  }

  cancel(): void {
    if (this.status === 'running') {
      this.emitLog('info', '用户取消');
      this.fail('Cancelled');
    }
  }

  private async handleNotification(data: Uint8Array): Promise<void> {
    if (this.status !== 'running') return;

    if (data[0] === 0x02) {
      // OTA 模式确认，开始传输
      this.emitEvent({ kind: 'StepChange', step: 'Transfer' });
      await this.sendNextChunk();
    } else if (data[0] === 0x03) {
      // ACK，发送下一块
      if (this.firmwareData && this.offset >= this.firmwareData.length) {
        // 传输完成，进入验证
        this.emitEvent({ kind: 'StepChange', step: 'Verify' });
        const crc = this.computeCrc32(this.firmwareData);
        const cmd = new Uint8Array([0x04, (crc >> 24) & 0xFF, (crc >> 16) & 0xFF, (crc >> 8) & 0xFF, crc & 0xFF]);
        await this.transport.writeCharacteristic(cmd);
      } else {
        await this.sendNextChunk();
      }
    } else if (data[0] === 0x05) {
      // CRC 验证通过
      this.emitEvent({ kind: 'StepChange', step: 'Activate' });
      await this.transport.writeCharacteristic(new Uint8Array([0x06]));
    } else if (data[0] === 0x07) {
      // 激活完成
      this.emitEvent({ kind: 'StepChange', step: 'Done' });
      this.status = 'completed';
      this.engineState = 'finished';
      this.callbacks.onFinished?.(true);
    }
  }

  private async sendNextChunk(): Promise<void> {
    if (!this.firmwareData || !this.config) return;

    const end = Math.min(this.offset + this.chunkSize, this.firmwareData.length);
    const chunk = this.firmwareData.slice(this.offset, end);

    // 添加数据头 [0x10, block_num]
    const blockNum = Math.floor(this.offset / this.chunkSize);
    const data = new Uint8Array(3 + chunk.length);
    data[0] = 0x10;
    data[1] = (blockNum >> 8) & 0xFF;
    data[2] = blockNum & 0xFF;
    data.set(chunk, 3);

    await this.transport.writeCharacteristic(data);
    this.emitEvent({ kind: 'Progress', bytes_done: end, bytes_total: this.firmwareData.length });

    this.offset = end;
  }

  private handleDisconnected(): void {
    if (this.status === 'running') {
      this.fail('设备已断开');
    }
  }

  private fail(error: string): void {
    this.status = 'failed';
    this.engineState = 'finished';
    this.emitLog('error', error);
    this.callbacks.onFinished?.(false, error);
  }

  private emitEvent(event: BleOperationEvent): void {
    if (event.kind === 'StepChange') {
      this.callbacks.onStepChange?.(event.step);
    } else if (event.kind === 'Progress') {
      this.callbacks.onProgress?.(event.bytes_done, event.bytes_total);
    } else if (event.kind === 'Log') {
      this.callbacks.onLog?.(event.level, event.message);
    }
  }

  private emitLog(level: string, message: string): void {
    this.callbacks.onLog?.(level, message);
  }

  private computeCrc32(data: Uint8Array): number {
    // 简化的 CRC32 计算（与 Rust 端一致）
    let crc = 0xFFFFFFFF;
    const table = this.getCrc32Table();
    for (let i = 0; i < data.length; i++) {
      const index = (crc ^ data[i]) & 0xFF;
      crc = (crc >>> 8) ^ table[index];
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  private getCrc32Table(): Uint32Array {
    const table = new Uint32Array(256);
    const poly = 0xEDB88320;
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let j = 0; j < 8; j++) {
        c = (c & 1) ? (poly ^ (c >>> 1)) : (c >>> 1);
      }
      table[i] = c;
    }
    return table;
  }

  terminate(): void {
    this.transport.disconnect();
  }
}
