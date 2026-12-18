import type { RamcodeBundle, RamcodeEntry } from '../contracts';
import { RESOURCE_PACK_FORMAT_VERSION } from '../contracts/resourcePack';
import { crc32 } from './crc32';

// 波特率档位数，对应 Rust types.rs 的 BAUD_RATE_TABLE；越界的下标引擎会回落到 115200
const MAX_BPS_INDEX = 13;
// 数据包长度字段是 u16
const MAX_PACKET_SIZE = 0xffff;

export type ResourcePackErrorCode =
  | 'not-json'
  | 'unsupported-format'
  | 'invalid-field'
  | 'chip-mismatch'
  | 'invalid-base64'
  | 'crc-mismatch'
  | 'empty-ramcode';

export class ResourcePackError extends Error {
  constructor(
    public readonly code: ResourcePackErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ResourcePackError';
  }
}

export interface ParsedResourcePack {
  chipId: string;
  chipName: string;
  version: string;
  createdAt: string;
  ramcode: RamcodeBundle;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireInt(field: string, value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new ResourcePackError('invalid-field', `资源包字段 ${field} 必须是 ${min}~${max} 的整数`);
  }
  return value;
}

function decodeBase64(field: string, value: unknown): Uint8Array {
  if (typeof value !== 'string' || value.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) {
    throw new ResourcePackError('invalid-base64', `资源包字段 ${field} 不是合法的 base64`);
  }
  let binary: string;
  try {
    binary = atob(value);
  } catch {
    throw new ResourcePackError('invalid-base64', `资源包字段 ${field} 不是合法的 base64`);
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function parseEntry(field: string, value: unknown): RamcodeEntry {
  if (!isRecord(value)) {
    throw new ResourcePackError('invalid-field', `资源包缺少 ${field}`);
  }

  const bytes = decodeBase64(`${field}.bytes`, value.bytes);
  if (bytes.length === 0) {
    throw new ResourcePackError('empty-ramcode', `${field} 的 ramcode 为空`);
  }

  const downloadAddress = requireInt(`${field}.download_address`, value.download_address, 0, 0xffffffff);
  const executionAddress = requireInt(`${field}.execution_address`, value.execution_address, 0, 0xffffffff);
  // ramcode 是 Thumb 代码，入口地址最低位必须为 1
  if ((executionAddress & 1) === 0) {
    throw new ResourcePackError('invalid-field', `${field}.execution_address 最低位必须为 1（Thumb 入口）`);
  }

  const expected = requireInt(`${field}.crc32`, value.crc32, 0, 0xffffffff);
  if (crc32(bytes) !== expected) {
    throw new ResourcePackError('crc-mismatch', `${field} 校验失败（CRC32 不匹配），资源包已损坏`);
  }

  return { bytes, download_address: downloadAddress, execution_address: executionAddress, crc32: expected };
}

/**
 * 解析并校验一个资源包。校验不通过时抛出 ResourcePackError，绝不返回部分结果。
 */
export function parseResourcePack(data: ArrayBuffer | string, expectedChipId?: string): ParsedResourcePack {
  let root: unknown;
  try {
    const text = typeof data === 'string' ? data : new TextDecoder().decode(data);
    root = JSON.parse(text);
  } catch {
    throw new ResourcePackError('not-json', '不是有效的资源包：文件内容不是 JSON（需要 .json 格式的资源包）');
  }
  if (!isRecord(root)) {
    throw new ResourcePackError('not-json', '不是有效的资源包：顶层必须是一个 JSON 对象');
  }

  if (root.format_version !== RESOURCE_PACK_FORMAT_VERSION) {
    throw new ResourcePackError(
      'unsupported-format',
      `不支持的资源包格式版本：${String(root.format_version)}（当前支持 ${RESOURCE_PACK_FORMAT_VERSION}）`,
    );
  }

  const chipId = root.chip_id;
  if (typeof chipId !== 'string' || chipId.length === 0) {
    throw new ResourcePackError('invalid-field', '资源包缺少 chip_id');
  }
  if (expectedChipId !== undefined && chipId !== expectedChipId) {
    throw new ResourcePackError('chip-mismatch', `资源包属于 ${chipId}，与所选芯片 ${expectedChipId} 不符`);
  }

  const source = root.ramcode;
  if (!isRecord(source)) {
    throw new ResourcePackError('invalid-field', '资源包缺少 ramcode 段');
  }

  if (typeof source.handshake !== 'string' || source.handshake.length === 0) {
    throw new ResourcePackError('invalid-field', '资源包字段 ramcode.handshake 不能为空');
  }
  if (typeof source.flash_support_chip_erase !== 'boolean') {
    throw new ResourcePackError('invalid-field', '资源包字段 ramcode.flash_support_chip_erase 必须是布尔值');
  }

  const crc32RamcodeSource = source.crc32_ramcode;
  const crc32Ramcode =
    crc32RamcodeSource === undefined || crc32RamcodeSource === null
      ? null
      : parseEntry('ramcode.crc32_ramcode', crc32RamcodeSource);

  const ramcode: RamcodeBundle = {
    handshake: source.handshake,
    bps_index: requireInt('ramcode.bps_index', source.bps_index, 0, MAX_BPS_INDEX),
    max_packet_size: requireInt('ramcode.max_packet_size', source.max_packet_size, 1, MAX_PACKET_SIZE),
    flash_start_address: requireInt('ramcode.flash_start_address', source.flash_start_address, 0, 0xffffffff),
    flash_support_chip_erase: source.flash_support_chip_erase,
    flash_unprotect: parseEntry('ramcode.flash_unprotect', source.flash_unprotect),
    flash_protect: parseEntry('ramcode.flash_protect', source.flash_protect),
    use_ramcode_crc32: source.use_ramcode_crc32 === true,
    crc32_ramcode: crc32Ramcode,
    crc32_ramcode_load_size_address: requireInt(
      'ramcode.crc32_ramcode_load_size_address',
      source.crc32_ramcode_load_size_address ?? 0,
      0,
      0xffffffff,
    ),
    crc32_result_address: requireInt('ramcode.crc32_result_address', source.crc32_result_address ?? 0, 0, 0xffffffff),
  };

  return {
    chipId,
    chipName: typeof root.chip_name === 'string' && root.chip_name ? root.chip_name : chipId,
    version: typeof root.version === 'string' && root.version ? root.version : '0.0.0',
    createdAt: typeof root.created_at === 'string' ? root.created_at : '',
    ramcode,
  };
}
