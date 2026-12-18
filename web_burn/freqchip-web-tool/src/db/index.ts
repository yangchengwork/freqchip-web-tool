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

    // Version 1: Initial schema
    this.version(1).stores({
      firmwares: '++id, sha256, name',
      devices: '++id, chipId, name',
      operations: '++id, deviceId, firmwareId, status, startedAt',
      operationLogs: '++id, operationId, timestamp',
      settings: 'key',
      resourcePackages: '++id, chipId, sha256',
    });

    // Version 2: Add upgradeAvailable field to operations (example migration)
    this.version(2)
      .stores({
        firmwares: '++id, sha256, name',
        devices: '++id, chipId, name',
        operations: '++id, deviceId, firmwareId, status, startedAt',
        operationLogs: '++id, operationId, timestamp',
        settings: 'key',
        resourcePackages: '++id, chipId, sha256',
      })
      .upgrade(async (tx) => {
        // Migration logic: add default values for new fields
        await tx.table('operations').toCollection().modify((op) => {
          // Example: if adding a new field with default value
          // op.newField = op.newField || 'default';
        });
      });
  }
}

export const db = new FreqchipDB();

export async function initDB(): Promise<void> {
  await db.open();
  console.log(`[DB] Database initialized, version: ${db.verno}`);
}

export async function getDBVersion(): Promise<number> {
  return db.verno;
}

export async function needsMigration(): Promise<boolean> {
  // Check if database needs migration
  // Dexie handles this automatically, but we can add custom checks here
  return false;
}
