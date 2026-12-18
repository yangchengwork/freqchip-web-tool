// 资源包生成的纯函数部分：供 build-resource-packs.js 和 audit-dist.js 共用，
// 并由 tests/buildResourcePacks.test.ts 与前端解析器做往返验证。
import { createHash } from 'node:crypto';

// CRC-32（IEEE 802.3），与 Rust crc32.rs / src/services/crc32.ts 同参
const CRC32_POLY = 0xedb88320;
const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let j = 0; j < 8; j++) {
    c = c & 1 ? CRC32_POLY ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c;
}

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function sha256Hex(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function parseAddress(value, field) {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 0xffffffff) {
    return value;
  }
  if (typeof value === 'string' && /^0x[0-9a-fA-F]{1,8}$/.test(value)) {
    return parseInt(value.slice(2), 16);
  }
  throw new Error(`${field} 必须是 0~0xFFFFFFFF 的整数或 0x 开头的十六进制字符串，实际为 ${JSON.stringify(value)}`);
}

/**
 * 校验一个 ramcode 源条目（可选钉住 SHA-256）并转成资源包条目。
 * @param {{ file: string, download_address: number|string, execution_address: number|string, sha256?: string }} entry
 * @param {Buffer} bytes
 */
export function buildPackEntry(entry, bytes) {
  if (bytes.length === 0) {
    throw new Error(`${entry.file} 是空文件`);
  }
  if (entry.sha256) {
    const actual = sha256Hex(bytes);
    if (actual !== entry.sha256.toLowerCase()) {
      throw new Error(
        `${entry.file} 的 SHA-256 与来源配置中记录的不一致，源文件已变化\n` +
        `  期望 ${entry.sha256}\n` +
        `  实际 ${actual}\n` +
        '请确认来源后更新 resource-packs.sources.json 里的 sha256，再重新生成。',
      );
    }
  }

  const downloadAddress = parseAddress(entry.download_address, `${entry.file} download_address`);
  const executionAddress = parseAddress(entry.execution_address, `${entry.file} execution_address`);
  // ramcode 是 Thumb 代码，入口地址最低位必须为 1
  if ((executionAddress & 1) === 0) {
    throw new Error(`${entry.file} execution_address 最低位必须为 1（Thumb 入口），实际为 0x${executionAddress.toString(16)}`);
  }

  return {
    bytes: bytes.toString('base64'),
    download_address: downloadAddress,
    execution_address: executionAddress,
    crc32: crc32(bytes),
  };
}

/**
 * 组装一颗芯片的资源包对象（字段名与 Rust resource::package::ResourcePackage 一致）。
 * @param {{ chipId: string, chip: object, unprotect: Buffer, protect: Buffer, createdAt: string }} params
 */
export function buildResourcePack({ chipId, chip, unprotect, protect, createdAt }) {
  return {
    format_version: 1,
    chip_id: chipId,
    chip_name: chip.chip_name ?? chipId,
    version: chip.version,
    created_at: createdAt,
    ramcode: {
      handshake: chip.handshake,
      bps_index: chip.bps_index,
      max_packet_size: chip.max_packet_size,
      flash_start_address: parseAddress(chip.flash_start_address, 'flash_start_address'),
      flash_support_chip_erase: Boolean(chip.flash_support_chip_erase),
      flash_unprotect: buildPackEntry(chip.flash_unprotect, unprotect),
      flash_protect: buildPackEntry(chip.flash_protect, protect),
      use_ramcode_crc32: false,
      crc32_ramcode: null,
      crc32_ramcode_load_size_address: 0,
      crc32_result_address: 0,
    },
  };
}

/**
 * 按前端 parseResourcePack 的同一套规则校验一个已生成的资源包，返回问题列表（空数组表示通过）。
 * @param {any} pack
 */
export function validateResourcePack(pack) {
  const problems = [];
  if (pack?.format_version !== 1) {
    problems.push(`format_version 应为 1，实际为 ${pack?.format_version}`);
  }
  if (typeof pack?.chip_id !== 'string' || pack.chip_id.length === 0) {
    problems.push('缺少 chip_id');
  }

  const ramcode = pack?.ramcode;
  if (!ramcode || typeof ramcode !== 'object') {
    problems.push('缺少 ramcode');
    return problems;
  }

  if (typeof ramcode.handshake !== 'string' || ramcode.handshake.length === 0) {
    problems.push('缺少 handshake');
  }
  if (!Number.isInteger(ramcode.bps_index) || ramcode.bps_index < 0 || ramcode.bps_index > 13) {
    problems.push(`bps_index 越界：${ramcode.bps_index}`);
  }
  if (!Number.isInteger(ramcode.max_packet_size) || ramcode.max_packet_size < 1) {
    problems.push(`max_packet_size 非法：${ramcode.max_packet_size}`);
  }

  for (const name of ['flash_unprotect', 'flash_protect']) {
    const entry = ramcode[name];
    if (!entry || typeof entry.bytes !== 'string' || entry.bytes.length === 0) {
      problems.push(`${name} 缺少 bytes`);
      continue;
    }
    const bytes = Buffer.from(entry.bytes, 'base64');
    if (bytes.length === 0) {
      problems.push(`${name} 的 ramcode 为空`);
      continue;
    }
    if (crc32(bytes) !== entry.crc32) {
      problems.push(`${name} CRC32 不匹配`);
    }
    if (!Number.isInteger(entry.execution_address) || (entry.execution_address & 1) === 0) {
      problems.push(`${name} execution_address 最低位必须为 1`);
    }
  }

  return problems;
}
