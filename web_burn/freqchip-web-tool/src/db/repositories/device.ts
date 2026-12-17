import { db, type DeviceRecord } from '../index';

export class DeviceRepository {
  async addOrUpdate(name: string, chipId: string): Promise<DeviceRecord> {
    const existing = await db.devices.where('name').equals(name).first();
    if (existing) {
      await db.devices.update(existing.id!, { lastConnectedAt: new Date().toISOString() });
      return { ...existing, lastConnectedAt: new Date().toISOString() };
    }

    const record: DeviceRecord = {
      name,
      chipId,
      lastConnectedAt: new Date().toISOString(),
    };

    const id = await db.devices.add(record);
    return { ...record, id: id as number };
  }

  async findById(id: number): Promise<DeviceRecord | undefined> {
    return db.devices.get(id);
  }

  async list(): Promise<DeviceRecord[]> {
    return db.devices.toArray();
  }

  async delete(id: number): Promise<void> {
    await db.devices.delete(id);
  }

  async deleteAll(): Promise<void> {
    await db.devices.clear();
  }
}

export const deviceRepo = new DeviceRepository();
