import { db, type FirmwareRecord } from '../index';

export class FirmwareRepository {
  async add(name: string, data: ArrayBuffer, sha256: string): Promise<FirmwareRecord> {
    const existing = await this.findBySha256(sha256);
    if (existing) {
      return existing;
    }

    const record: FirmwareRecord = {
      name,
      sha256,
      size: data.byteLength,
      data,
      createdAt: new Date().toISOString(),
    };

    const id = await db.firmwares.add(record);
    return { ...record, id: id as number };
  }

  async findById(id: number): Promise<FirmwareRecord | undefined> {
    return db.firmwares.get(id);
  }

  async findBySha256(sha256: string): Promise<FirmwareRecord | undefined> {
    return db.firmwares.where('sha256').equals(sha256).first();
  }

  async list(): Promise<FirmwareRecord[]> {
    return db.firmwares.toArray();
  }

  async delete(id: number): Promise<void> {
    await db.firmwares.delete(id);
  }

  async deleteAll(): Promise<void> {
    await db.firmwares.clear();
  }
}

export const firmwareRepo = new FirmwareRepository();
