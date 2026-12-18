import type { BleOtaConfig } from '../contracts/ble';

export interface BleTransport {
  /** 连接设备 */
  connect(): Promise<void>;
  /** 断开连接 */
  disconnect(): Promise<void>;
  /** 是否已连接 */
  isConnected(): boolean;
  /** 写入特征 */
  writeCharacteristic(data: Uint8Array): Promise<void>;
  /** 启用通知 */
  enableNotifications(): Promise<void>;
  /** 设置通知回调 */
  onNotification(callback: (data: Uint8Array) => void): void;
  /** 设置断连回调 */
  onDisconnected(callback: () => void): void;
}

export class MockBleTransport implements BleTransport {
  private connected = false;
  private notificationCallback: ((data: Uint8Array) => void) | null = null;
  private disconnectedCallback: (() => void) | null = null;
  private config: BleOtaConfig | null = null;
  private step = 0;

  async connect(): Promise<void> {
    this.connected = true;
    this.step = 0;
    // 模拟连接延迟
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    if (this.disconnectedCallback) {
      this.disconnectedCallback();
    }
  }

  isConnected(): boolean {
    return this.connected;
  }

  async writeCharacteristic(data: Uint8Array): Promise<void> {
    if (!this.connected) {
      throw new Error('Not connected');
    }

    // 模拟写入延迟
    await new Promise(resolve => setTimeout(resolve, 50));

    // 根据写入的数据模拟响应
    if (data[0] === 0x01) {
      // 进入 OTA 模式命令，返回确认
      setTimeout(() => {
        if (this.notificationCallback) {
          this.notificationCallback(new Uint8Array([0x02]));
        }
      }, 100);
    } else if (data[0] === 0x10) {
      // 数据传输，返回 ACK
      setTimeout(() => {
        if (this.notificationCallback) {
          this.notificationCallback(new Uint8Array([0x03]));
        }
      }, 50);
    } else if (data[0] === 0x04) {
      // CRC 验证，返回成功
      setTimeout(() => {
        if (this.notificationCallback) {
          this.notificationCallback(new Uint8Array([0x05]));
        }
      }, 100);
    } else if (data[0] === 0x06) {
      // 激活，返回成功
      setTimeout(() => {
        if (this.notificationCallback) {
          this.notificationCallback(new Uint8Array([0x07]));
        }
      }, 100);
    }
  }

  async enableNotifications(): Promise<void> {
    if (!this.connected) {
      throw new Error('Not connected');
    }

    // 模拟启用通知延迟
    await new Promise(resolve => setTimeout(resolve, 50));

    // 通知已启用，发送确认
    if (this.notificationCallback) {
      this.notificationCallback(new Uint8Array([]));
    }
  }

  onNotification(callback: (data: Uint8Array) => void): void {
    this.notificationCallback = callback;
  }

  onDisconnected(callback: () => void): void {
    this.disconnectedCallback = callback;
  }

  setConfig(config: BleOtaConfig): void {
    this.config = config;
  }
}
