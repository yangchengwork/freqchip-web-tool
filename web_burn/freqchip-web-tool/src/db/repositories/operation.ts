import { db, type OperationRecord, type OperationLogRecord } from '../index';

export interface OperationSnapshot {
  deviceId: number;
  firmwareId: number;
  chipId: string;
  firmwareName: string;
  firmwareSha256: string;
}

export class OperationRepository {
  async start(snapshot: OperationSnapshot): Promise<OperationRecord> {
    const record: OperationRecord = {
      deviceId: snapshot.deviceId,
      firmwareId: snapshot.firmwareId,
      status: 'interrupted', // Start as interrupted, update to completed/failed when done
      startedAt: new Date().toISOString(),
    };

    const id = await db.operations.add(record);
    return { ...record, id: id as number };
  }

  async complete(id: number, durationMs: number): Promise<void> {
    await db.operations.update(id, {
      status: 'completed',
      finishedAt: new Date().toISOString(),
      durationMs,
    });
  }

  async fail(id: number, durationMs: number): Promise<void> {
    await db.operations.update(id, {
      status: 'failed',
      finishedAt: new Date().toISOString(),
      durationMs,
    });
  }

  async markInterruptedAsFailed(): Promise<number> {
    const interrupted = await db.operations.where('status').equals('interrupted').toArray();
    for (const op of interrupted) {
      await db.operations.update(op.id!, {
        status: 'failed',
        finishedAt: new Date().toISOString(),
      });
    }
    return interrupted.length;
  }

  async findById(id: number): Promise<OperationRecord | undefined> {
    return db.operations.get(id);
  }

  async list(limit = 100): Promise<OperationRecord[]> {
    return db.operations.orderBy('startedAt').reverse().limit(limit).toArray();
  }

  async addLog(operationId: number, level: string, message: string): Promise<void> {
    const record: OperationLogRecord = {
      operationId,
      level,
      message,
      timestamp: new Date().toISOString(),
    };
    await db.operationLogs.add(record);
  }

  async addLogsBatch(operationId: number, logs: Array<{ level: string; message: string }>): Promise<void> {
    const records: OperationLogRecord[] = logs.map(log => ({
      operationId,
      level: log.level,
      message: log.message,
      timestamp: new Date().toISOString(),
    }));
    await db.operationLogs.bulkAdd(records);
  }

  async getLogs(operationId: number): Promise<OperationLogRecord[]> {
    return db.operationLogs.where('operationId').equals(operationId).sortBy('timestamp');
  }

  async deleteAll(): Promise<void> {
    await db.operations.clear();
    await db.operationLogs.clear();
  }
}

export const operationRepo = new OperationRepository();
