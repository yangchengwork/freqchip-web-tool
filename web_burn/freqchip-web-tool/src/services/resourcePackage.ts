import { resourcePackageRepo } from '../db/repositories/resourcePackage';
import { computeSHA256 } from './crypto';

export interface ResourcePackageImportResult {
  id: number;
  chipId: string;
  version: string;
  sha256: string;
  wasDuplicate: boolean;
}

export interface ResourcePackageInfo {
  id: number;
  chipId: string;
  version: string;
  sha256: string;
  source: string;
  importedAt: string;
  size: number;
}

export class ResourcePackageService {
  async importFromFile(file: File): Promise<ResourcePackageImportResult> {
    const data = await file.arrayBuffer();
    const sha256 = await computeSHA256(data);

    const existing = await resourcePackageRepo.findBySha256(sha256);
    if (existing) {
      return {
        id: existing.id!,
        chipId: existing.chipId,
        version: existing.version,
        sha256,
        wasDuplicate: true,
      };
    }

    const metadata = this.extractMetadata(file.name);
    const record = await resourcePackageRepo.add(
      metadata.chipId,
      metadata.version,
      sha256,
      data,
      'file-import',
    );

    return {
      id: record.id!,
      chipId: record.chipId,
      version: record.version,
      sha256,
      wasDuplicate: false,
    };
  }

  async importFromUrl(url: string, chipId: string, version: string): Promise<ResourcePackageImportResult> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch resource package: ${response.statusText}`);
    }

    const data = await response.arrayBuffer();
    const sha256 = await computeSHA256(data);

    const existing = await resourcePackageRepo.findBySha256(sha256);
    if (existing) {
      return {
        id: existing.id!,
        chipId: existing.chipId,
        version: existing.version,
        sha256,
        wasDuplicate: true,
      };
    }

    const record = await resourcePackageRepo.add(chipId, version, sha256, data, url);

    return {
      id: record.id!,
      chipId: record.chipId,
      version: record.version,
      sha256,
      wasDuplicate: false,
    };
  }

  async list(): Promise<ResourcePackageInfo[]> {
    const records = await resourcePackageRepo.list();
    return records.map(r => ({
      id: r.id!,
      chipId: r.chipId,
      version: r.version,
      sha256: r.sha256,
      source: r.source,
      importedAt: r.importedAt,
      size: r.data.byteLength,
    }));
  }

  async delete(id: number): Promise<void> {
    await resourcePackageRepo.delete(id);
  }

  async deleteAll(): Promise<void> {
    await resourcePackageRepo.deleteAll();
  }

  async getById(id: number): Promise<ArrayBuffer | null> {
    const record = await resourcePackageRepo.findById(id);
    return record?.data ?? null;
  }

  private extractMetadata(filename: string): { chipId: string; version: string } {
    const match = filename.match(/^([A-Za-z0-9_]+)[-_]v?(\d+\.\d+\.\d+)/);
    if (match) {
      return { chipId: match[1], version: match[2] };
    }
    return { chipId: 'unknown', version: '0.0.0' };
  }
}

export const resourcePackageService = new ResourcePackageService();
