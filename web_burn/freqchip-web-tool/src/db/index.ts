import Dexie, { type Table } from 'dexie';

export interface FirmwareRecord {
  id?: number;
  name: string;
  sha256: string;
  size: number;
  data: ArrayBuffer;
  createdAt: string;
}

export interface DeviceRecord {
  id?: number;
  name: string;
  chipId: string;
  lastConnectedAt?: string;
}

export interface OperationRecord {
  id?: number;
  deviceId: number;
  firmwareId: number;
  status: 'completed' | 'failed' | 'interrupted';
  startedAt: string;
  finishedAt?: string;
  durationMs?: number;
}

export interface OperationLogRecord {
  id?: number;
  operationId: number;
  level: string;
  message: string;
  timestamp: string;
}

export interface SettingRecord {
  key: string;
  value: unknown;
}

export interface ResourcePackageRecord {
  id?: number;
  chipId: string;
  version: string;
  sha256: string;
  data: ArrayBuffer;
  source: string;
  importedAt: string;
}

export class FreqchipDB extends Dexie {
  firmwares!: Table<FirmwareRecord>;
  devices!: Table<DeviceRecord>;
  operations!: Table<OperationRecord>;
  operationLogs!: Table<OperationLogRecord>;
  settings!: Table<SettingRecord>;
  resourcePackages!: Table<ResourcePackageRecord>;

  constructor() {
    super('freqchip-web-tool');
    this.version(1).stores({
      firmwares: '++id, sha256, name',
      devices: '++id, chipId, name',
      operations: '++id, deviceId, firmwareId, status, startedAt',
      operationLogs: '++id, operationId, timestamp',
      settings: 'key',
      resourcePackages: '++id, chipId, sha256',
    });
  }
}

export const db = new FreqchipDB();

export async function initDB(): Promise<void> {
  await db.open();
  console.log('[DB] Database initialized');
}
