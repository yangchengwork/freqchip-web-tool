import type { TransportPort } from '../contracts';

export interface PortInfo {
  usbVendorId?: number;
  usbProductId?: number;
}

export class WebSerialTransport implements TransportPort {
  private port: SerialPort | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private readCallback: ((bytes: Uint8Array) => void) | null = null;
  private readLoopRunning = false;
  private selectedPort: SerialPort | null = null;

  async requestPort(): Promise<PortInfo> {
    const port = await navigator.serial.requestPort();
    this.selectedPort = port;
    const info = port.getInfo();
    return {
      usbVendorId: info.usbVendorId,
      usbProductId: info.usbProductId,
    };
  }

  hasSelectedPort(): boolean {
    return this.selectedPort !== null;
  }

  async open(baudRate: number): Promise<void> {
    const port = this.selectedPort ?? await navigator.serial.requestPort();
    this.selectedPort = port;
    await port.open({ baudRate });
    this.port = port;
    this.writer = port.writable?.getWriter() ?? null;
    this.reader = port.readable?.getReader() ?? null;
  }

  async reconfigure(baudRate: number): Promise<void> {
    const port = this.selectedPort;
    if (!port) throw new Error('No port selected');

    this.readLoopRunning = false;
    try { this.reader?.releaseLock(); } catch {}
    try { this.writer?.releaseLock(); } catch {}
    try { await port.close(); } catch {}
    this.reader = null;
    this.writer = null;
    this.port = null;

    await port.open({ baudRate });
    this.port = port;
    this.writer = port.writable?.getWriter() ?? null;
    this.reader = port.readable?.getReader() ?? null;
  }

  async write(data: Uint8Array): Promise<void> {
    if (!this.writer) throw new Error('Port not open');
    await this.writer.write(data);
  }

  async close(): Promise<void> {
    this.readLoopRunning = false;
    try { this.reader?.releaseLock(); } catch {}
    try { this.writer?.releaseLock(); } catch {}
    try { await this.port?.close(); } catch {}
    this.reader = null;
    this.writer = null;
    this.port = null;
  }

  disconnect(): void {
    this.close();
    this.selectedPort = null;
  }

  isOpen(): boolean {
    return this.port !== null;
  }

  startReading(callback: (bytes: Uint8Array) => void): void {
    this.readCallback = callback;
    this.readLoopRunning = true;
    this.readLoop();
  }

  private async readLoop(): Promise<void> {
    while (this.readLoopRunning && this.reader) {
      try {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (value && this.readCallback) {
          this.readCallback(value);
        }
      } catch (err) {
        if (this.readLoopRunning) {
          console.error('[SerialTransport] Read error:', err);
        }
        break;
      }
    }
  }
}
