import { resourcePackageRepo } from '../db/repositories/resourcePackage';
import type { RamcodeBundle } from '../contracts';
import { computeSHA256 } from './crypto';
import { parseResourcePack, type ParsedResourcePack } from './resourcePack';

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

export type RamcodeSource = 'imported' | 'builtin' | 'none';

export interface ResolvedRamcode {
  chipId: string;
  source: RamcodeSource;
  /** source 为 none 时为 null；调用方必须据此拒绝烧录，不得回落到默认参数 */
  ramcode: RamcodeBundle | null;
  version: string | null;
}

export class ResourcePackageService {
  async importFromFile(file: File): Promise<ResourcePackageImportResult> {
    const data = await file.arrayBuffer();
    // Validate before storing so a non-pack file never lands in the library
    const pack = parseResourcePack(data);
    return this.storePack(data, pack, 'file-import');
  }

  async importFromUrl(url: string): Promise<ResourcePackageImportResult> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch resource package: ${response.statusText}`);
    }

    const data = await response.arrayBuffer();
    const pack = parseResourcePack(data);
    return this.storePack(data, pack, url);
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

  // Chip and version always come from the pack content, never from the file name or URL
  private async storePack(
    data: ArrayBuffer,
    pack: ParsedResourcePack,
    source: string,
  ): Promise<ResourcePackageImportResult> {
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

    const record = await resourcePackageRepo.add(pack.chipId, pack.version, sha256, data, source);

    return {
      id: record.id!,
      chipId: record.chipId,
      version: record.version,
      sha256,
      wasDuplicate: false,
    };
  }
}

export const resourcePackageService = new ResourcePackageService();

// Built-in packs are only requested from builds that ship them (VITE_RESOURCE_PACKS=1),
// so a public build without packs never issues a doomed 404 request.
function builtinPacksEnabled(): boolean {
  return import.meta.env.VITE_RESOURCE_PACKS === '1';
}

export function builtinPackUrl(chipId: string): string {
  return `${import.meta.env.BASE_URL}resource-packs/${chipId.toLowerCase()}.json`;
}

async function loadBuiltinPack(chipId: string): Promise<ParsedResourcePack | null> {
  const url = builtinPackUrl(chipId);
  try {
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) {
      if (response.status !== 404) {
        console.error(`[ResourcePack] 内置资源包请求失败：${url}（HTTP ${response.status}）`);
      }
      return null;
    }
    return parseResourcePack(await response.arrayBuffer(), chipId);
  } catch (err) {
    console.error(`[ResourcePack] 内置资源包不可用：${url}`, err);
    return null;
  }
}

/**
 * 解析一颗芯片可用的 ramcode：已导入的资源包（最新优先）→ 站点内置资源包 → none。
 * 任何一步失败都只是"不可用"，绝不返回默认参数。
 */
export async function resolveRamcodeBundle(chipId: string): Promise<ResolvedRamcode> {
  const imported = (await resourcePackageRepo.findByChipId(chipId))
    .slice()
    .sort((a, b) => b.importedAt.localeCompare(a.importedAt));

  // A record that fails to parse (e.g. a legacy opaque .bin) is skipped rather than trusted
  for (const record of imported) {
    try {
      const pack = parseResourcePack(record.data, chipId);
      return { chipId, source: 'imported', ramcode: pack.ramcode, version: pack.version };
    } catch (err) {
      console.warn(`[ResourcePack] 已导入的资源包 #${record.id} 无法解析，已跳过：${(err as Error).message}`);
    }
  }

  if (builtinPacksEnabled()) {
    const pack = await loadBuiltinPack(chipId);
    if (pack) {
      return { chipId, source: 'builtin', ramcode: pack.ramcode, version: pack.version };
    }
  }

  return { chipId, source: 'none', ramcode: null, version: null };
}
