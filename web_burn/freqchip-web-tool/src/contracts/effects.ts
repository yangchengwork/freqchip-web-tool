export type BurnStep =
  | 'Handshake'
  | 'StorageStatus'
  | 'BaudChange'
  | 'FlashUnprotect'
  | 'Erase'
  | 'WriteFlash'
  | 'FlashProtect'
  | 'CrcVerify'
  | 'Done';

export type LogLevel = 'info' | 'warn' | 'error';

export type OperationEvent =
  | { kind: 'StepChange'; step: BurnStep }
  | { kind: 'Progress'; bytes_done: number; bytes_total: number }
  | { kind: 'Log'; level: LogLevel; message: string };

export interface BurnResult {
  success: boolean;
  error?: string;
  duration_ms: number;
  bytes_written: number;
  crc_match: boolean;
}

export type EngineEffect =
  | { type: 'TransportWrite'; request_id: number; bytes: Uint8Array }
  | { type: 'ReconfigureSerial'; request_id: number; baud_rate: number }
  | { type: 'CloseTransport' }
  | { type: 'ArmTimer'; timer_id: number; delay_ms: number }
  | { type: 'CancelTimer'; timer_id: number }
  | { type: 'OperationEvent'; event: OperationEvent }
  | { type: 'Finished'; success: boolean; error?: string; duration_ms: number; bytes_written: number; crc_match: boolean };
