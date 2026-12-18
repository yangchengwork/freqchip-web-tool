import { db, type FirmwareRecord, type DeviceRecord, type OperationRecord, type OperationLogRecord, type SettingRecord } from '../db';
import { unzipSync, strFromU8 } from 'fflate';
import { computeSHA256 } from './crypto';
import type { BackupManifest } from './backup';

export interface RestoreResult {
  success: boolean;
  error?: string;
  counts: {
    firmwares: number;
    devices: number;
    operations: number;
    operationLogs: number;
    settings: number;
  };
  conflicts: {
    firmwares: number;
    devices: number;
  };
}

export interface RestoreOptions {
  /** 冲突处理策略：'skip' 跳过已存在的，'overwrite' 覆盖 */
  conflictStrategy: 'skip' | 'overwrite';
}

const MAX_UNCOMPRESSED_SIZE = 500 * 1024 * 1024; // 500MB limit

export class RestoreService {
  async restoreFromZip(zipBlob: Blob, options: RestoreOptions = { conflictStrategy: 'skip' }): Promise<RestoreResult> {
    const result: RestoreResult = {
      success: false,
      counts: { firmwares: 0, devices: 0, operations: 0, operationLogs: 0, settings: 0 },
      conflicts: { firmwares: 0, devices: 0 },
    };

    try {
      // Read ZIP file - use FileReader for compatibility with fake-indexeddb
      const zipBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(zipBlob);
      });
      const zipData = new Uint8Array(zipBuffer);

      // Check size limit
      if (zipData.length > MAX_UNCOMPRESSED_SIZE) {
        result.error = '备份文件过大';
        return result;
      }

      // Extract ZIP
      const files = unzipSync(zipData);

      // Validate manifest
      if (!files['manifest.json']) {
        result.error = '缺少 manifest.json';
        return result;
      }

      const manifest: BackupManifest = JSON.parse(strFromU8(files['manifest.json']));
      if (manifest.version !== 1) {
        result.error = `不支持的备份版本: ${manifest.version}`;
        return result;
      }

      // Start transaction
      await db.transaction('rw', 
        [db.settings, db.devices, db.operations, db.operationLogs, db.firmwares],
        async () => {
          // Restore settings
          if (files['settings.json']) {
            const settings: SettingRecord[] = JSON.parse(strFromU8(files['settings.json']));
            for (const setting of settings) {
              await db.settings.put(setting);
              result.counts.settings++;
            }
          }

          // Restore devices
          if (files['devices.json']) {
            const devices: DeviceRecord[] = JSON.parse(strFromU8(files['devices.json']));
            for (const device of devices) {
              const existing = await db.devices.get(device.id!);
              if (existing) {
                result.conflicts.devices++;
                if (options.conflictStrategy === 'skip') continue;
              }
              await db.devices.put(device);
              result.counts.devices++;
            }
          }

          // Restore operations
          if (files['operations.json']) {
            const operations: OperationRecord[] = JSON.parse(strFromU8(files['operations.json']));
            for (const operation of operations) {
              await db.operations.put(operation);
              result.counts.operations++;
            }
          }

          // Restore operation logs
          if (files['operation_logs.json']) {
            const logs: OperationLogRecord[] = JSON.parse(strFromU8(files['operation_logs.json']));
            for (const log of logs) {
              await db.operationLogs.put(log);
              result.counts.operationLogs++;
            }
          }

          // Restore firmwares
          if (files['firmwares.json']) {
            const firmwareMetadata: Array<Omit<FirmwareRecord, 'data'>> = JSON.parse(strFromU8(files['firmwares.json']));
            
            for (const meta of firmwareMetadata) {
              // Check if firmware binary exists in backup
              // Try multiple patterns since ID might be undefined or different
              const binaryFiles = Object.keys(files).filter(name => {
                if (!name.startsWith('firmwares/')) return false;
                if (!name.endsWith('.bin')) return false;
                // Check if SHA matches
                return name.includes(meta.sha256.slice(0, 8));
              });

              if (binaryFiles.length > 0) {
                const binaryFile = binaryFiles[0];
                const binaryData = files[binaryFile];
                
                // Verify SHA-256
                const sha256 = await computeSHA256(binaryData.buffer);
                if (sha256 !== meta.sha256) {
                  console.warn(`固件 ${meta.name} SHA-256 不匹配，跳过`);
                  continue;
                }

                // Check for existing firmware
                const existing = await db.firmwares.where('sha256').equals(meta.sha256).first();
                if (existing) {
                  result.conflicts.firmwares++;
                  if (options.conflictStrategy === 'skip') continue;
                  // Overwrite: delete old and add new
                  await db.firmwares.delete(existing.id!);
                }

                const firmware: FirmwareRecord = {
                  id: meta.id,
                  name: meta.name,
                  sha256: meta.sha256,
                  size: meta.size,
                  data: binaryData.buffer,
                  createdAt: meta.createdAt,
                };
                await db.firmwares.put(firmware);
                result.counts.firmwares++;
              } else {
                // No binary in backup, skip
                console.warn(`固件 ${meta.name} 二进制文件缺失，跳过`);
              }
            }
          }
        }
      );

      result.success = true;
    } catch (err) {
      result.error = `恢复失败: ${err}`;
    }

    return result;
  }

  async validateBackup(zipBlob: Blob): Promise<{ valid: boolean; manifest?: BackupManifest; error?: string }> {
    try {
      // Use FileReader for compatibility with fake-indexeddb
      const zipBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(zipBlob);
      });
      const zipData = new Uint8Array(zipBuffer);

      if (zipData.length > MAX_UNCOMPRESSED_SIZE) {
        return { valid: false, error: '备份文件过大' };
      }

      const files = unzipSync(zipData);

      if (!files['manifest.json']) {
        return { valid: false, error: '缺少 manifest.json' };
      }

      const manifest: BackupManifest = JSON.parse(strFromU8(files['manifest.json']));
      
      if (manifest.version !== 1) {
        return { valid: false, error: `不支持的备份版本: ${manifest.version}`, manifest };
      }

      return { valid: true, manifest };
    } catch (err) {
      return { valid: false, error: `验证失败: ${err}` };
    }
  }
}

export const restoreService = new RestoreService();
