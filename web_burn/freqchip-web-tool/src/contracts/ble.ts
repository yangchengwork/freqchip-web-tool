import type { BurnStep } from './effects';

/** BLE OTA 配置 */
export interface BleOtaConfig {
  /** 服务 UUID */
  service_uuid: string;
  /** 数据特征 UUID */
  data_char_uuid: string;
  /** 控制特征 UUID */
  control_char_uuid: string;
  /** MTU 大小 */
  mtu: number;
  /** 超时时间（毫秒） */
  timeout_ms: number;
}

/** BLE OTA 步骤 */
export type BleOtaStep =
  | 'Connect'
  | 'DiscoverServices'
  | 'EnableNotifications'
  | 'EnterOtaMode'
  | 'Transfer'
  | 'Verify'
  | 'Activate'
  | 'Done';

/** BLE 操作事件 */
export type BleOperationEvent =
  | { kind: 'StepChange'; step: BleOtaStep }
  | { kind: 'Progress'; bytes_done: number; bytes_total: number }
  | { kind: 'Log'; level: string; message: string };

/** BLE OTA 效果（从 Engine 到 Transport） */
export type BleEffect =
  | { type: 'WriteCharacteristic'; data: Uint8Array }
  | { type: 'EnableNotifications' }
  | { type: 'OperationEvent'; event: BleOperationEvent }
  | { type: 'Finished'; success: boolean; error?: string; bytes_written: number };

/** BLE OTA 事件（从 Transport 到 Engine） */
export type BleEngineEvent =
  | { type: 'Start'; config: BleOtaConfig; firmware_data: Uint8Array }
  | { type: 'Notification'; data: Uint8Array }
  | { type: 'WriteCompleted' }
  | { type: 'Connected' }
  | { type: 'Disconnected' }
  | { type: 'Timeout' }
  | { type: 'CancelRequested' };
