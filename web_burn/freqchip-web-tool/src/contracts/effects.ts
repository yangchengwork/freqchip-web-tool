import type { SessionId, RequestId } from './events';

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
  | { kind: 'Progress'; bytesDone: number; bytesTotal: number }
  | { kind: 'Log'; level: LogLevel; message: string };

export interface BurnResult {
  success: boolean;
  error?: string;
  durationMs: number;
  bytesWritten: number;
  crcMatch: boolean;
}

export type EngineEffect =
  | { type: 'TransportWrite'; sessionId: SessionId; requestId: RequestId; bytes: Uint8Array }
  | { type: 'ReconfigureSerial'; sessionId: SessionId; requestId: RequestId; baudRate: number }
  | { type: 'CloseTransport'; sessionId: SessionId }
  | { type: 'ArmTimer'; sessionId: SessionId; timerId: number; delayMs: number }
  | { type: 'CancelTimer'; sessionId: SessionId; timerId: number }
  | { type: 'OperationEvent'; sessionId: SessionId; event: OperationEvent }
  | { type: 'Finished'; sessionId: SessionId; result: BurnResult };
