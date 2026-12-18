export type RequestId = number;
export type SessionId = string;

export interface RamcodeEntry {
  bytes: Uint8Array;
  download_address: number;
  execution_address: number;
  crc32: number;
}

export interface RamcodeBundle {
  handshake: string;
  bps_index: number;
  max_packet_size: number;
  flash_start_address: number;
  flash_support_chip_erase: boolean;
  flash_unprotect: RamcodeEntry;
  flash_protect: RamcodeEntry;
  use_ramcode_crc32: boolean;
  crc32_ramcode: RamcodeEntry | null;
  crc32_ramcode_load_size_address: number;
  crc32_result_address: number;
}

export interface BurnConfig {
  chip_id: string;
  baud_rate_index: number;
  firmware_start_address: number;
  chip_erase: boolean;
  erase_length: number;
  auto_restart: boolean;
  ramcode: RamcodeBundle;
}

export type EngineEvent =
  | { type: 'Start'; config: BurnConfig; firmware_data: Uint8Array }
  | { type: 'RxBytes'; bytes: Uint8Array }
  | { type: 'WriteCompleted' }
  | { type: 'Reconfigured' }
  | { type: 'DeadlineFired'; timer_id: number }
  | { type: 'Disconnected' }
  | { type: 'CancelRequested' };
