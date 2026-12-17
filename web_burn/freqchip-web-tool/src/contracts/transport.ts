export interface TransportPort {
  open(baudRate: number): Promise<void>;
  reconfigure(baudRate: number): Promise<void>;
  write(data: Uint8Array): Promise<void>;
  close(): Promise<void>;
  isOpen(): boolean;
}
