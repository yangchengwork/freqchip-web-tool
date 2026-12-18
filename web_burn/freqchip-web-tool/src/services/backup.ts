import { db } from '../db';
import { zipSync, strToU8 } from 'fflate';
import { computeSHA256 } from './crypto';

export interface BackupManifest {
  version: number;
  createdAt: string;
  appVersion: string;
  counts: {
    firmwares: number;
    devices: number;
    operations: number;
    operationLogs: number;
    settings: number;
  };
}

export interface BackupOptions {
  includeFirmwareBinaries: boolean;
}

export class BackupService {
  async createBackup(options: BackupOptions = { includeFirmwareBinaries: true }): Promise<Blob> {
    const files: Record<string, Uint8Array> = {};

    // Export settings
    const settings = await db.settings.toArray();
    files['settings.json'] = strToU8(JSON.stringify(settings, null, 2));

    // Export devices
    const devices = await db.devices.toArray();
    files['devices.json'] = strToU8(JSON.stringify(devices, null, 2));

    // Export operations
    const operations = await db.operations.toArray();
    files['operations.json'] = strToU8(JSON.stringify(operations, null, 2));

    // Export operation logs
    const operationLogs = await db.operationLogs.toArray();
    files['operation_logs.json'] = strToU8(JSON.stringify(operationLogs, null, 2));

    // Export firmwares (metadata + optional binaries)
    const firmwares = await db.firmwares.toArray();
    const firmwareMetadata = firmwares.map(f => ({
      id: f.id,
      name: f.name,
      sha256: f.sha256,
      size: f.size,
      createdAt: f.createdAt,
    }));
    files['firmwares.json'] = strToU8(JSON.stringify(firmwareMetadata, null, 2));

    // Export firmware binaries if requested
    if (options.includeFirmwareBinaries) {
      for (const firmware of firmwares) {
        const filename = `firmwares/${firmware.id}_${firmware.sha256.slice(0, 8)}.bin`;
        files[filename] = new Uint8Array(firmware.data);
      }
    }

    // Create manifest
    const manifest: BackupManifest = {
      version: 1,
      createdAt: new Date().toISOString(),
      appVersion: '0.1.0',
      counts: {
        firmwares: firmwares.length,
        devices: devices.length,
        operations: operations.length,
        operationLogs: operationLogs.length,
        settings: settings.length,
      },
    };
    files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2));

    // Create ZIP
    const zipData = zipSync(files, { level: 6 });
    return new Blob([zipData], { type: 'application/zip' });
  }

  async downloadBackup(options?: BackupOptions): Promise<void> {
    const blob = await this.createBackup(options);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `freqchip-backup-${new Date().toISOString().slice(0, 10)}.zip`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}

export const backupService = new BackupService();
