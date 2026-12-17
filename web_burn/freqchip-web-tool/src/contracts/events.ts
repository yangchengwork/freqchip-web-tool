export type RequestId = number;
export type SessionId = string;

export interface RamcodeEntry {
  bytes: Uint8Array;
  downloadAddress: number;
  executionAddress: number;
  crc32: number;
}

export interface RamcodeBundle {
  handshake: string;
  bpsIndex: number;
  maxPacketSize: number;
  flashStartAddress: number;
  flashSupportChipErase: boolean;
  flashUnprotect: RamcodeEntry;
  flashProtect: RamcodeEntry;
  useRamcodeCrc32: boolean;
  crc32Ramcode: RamcodeEntry | null;
  crc32RamcodeLoadSizeAddress: number;
  crc32ResultAddress: number;
}

export interface BurnStartConfig {
  chipId: string;
  baudRate: number;
  firmwareStartAddress: number;
  chipErase: boolean;
  eraseLength: number;
  autoRestart: boolean;
  ramcode: RamcodeBundle;
}

export type EngineEvent =
  | { type: 'Start'; sessionId: SessionId; config: BurnStartConfig }
  | { type: 'RxBytes'; sessionId: SessionId; requestId: RequestId; bytes: Uint8Array }
  | { type: 'WriteCompleted'; sessionId: SessionId; requestId: RequestId }
  | { type: 'Reconfigured'; sessionId: SessionId; requestId: RequestId }
  | { type: 'DeadlineFired'; sessionId: SessionId; timerId: number }
  | { type: 'Disconnected'; sessionId: SessionId }
  | { type: 'CancelRequested'; sessionId: SessionId };
