import { db, type ResourcePackageRecord } from '../index';

export class ResourcePackageRepository {
  async add(
    chipId: string,
    version: string,
    sha256: string,
    data: ArrayBuffer,
    source: string,
  ): Promise<ResourcePackageRecord> {
    const existing = await this.findBySha256(sha256);
    if (existing) {
      return existing;
    }

    const record: ResourcePackageRecord = {
      chipId,
      version,
      sha256,
      data,
      source,
      importedAt: new Date().toISOString(),
    };

    const id = await db.resourcePackages.add(record);
    return { ...record, id: id as number };
  }

  async findById(id: number): Promise<ResourcePackageRecord | undefined> {
    return db.resourcePackages.get(id);
  }

  async findByChipId(chipId: string): Promise<ResourcePackageRecord[]> {
    return db.resourcePackages.where('chipId').equals(chipId).toArray();
  }

  async findBySha256(sha256: string): Promise<ResourcePackageRecord | undefined> {
    return db.resourcePackages.where('sha256').equals(sha256).first();
  }

  async list(): Promise<ResourcePackageRecord[]> {
    return db.resourcePackages.toArray();
  }

  async delete(id: number): Promise<void> {
    await db.resourcePackages.delete(id);
  }

  async deleteAll(): Promise<void> {
    await db.resourcePackages.clear();
  }
}

export const resourcePackageRepo = new ResourcePackageRepository();
