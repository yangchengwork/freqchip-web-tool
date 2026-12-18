import { crc32 as nodeCrc32 } from 'node:zlib'
import type { ResourcePackJson, ResourcePackRamcodeJson } from '../../src/contracts/resourcePack'

/**
 * 测试用合成 ramcode：确定性填充字节，不是真实的芯片代码。
 * CRC32 取 Node 自带的 zlib.crc32 作为独立参照，不依赖被测实现。
 */
export function syntheticBytes(seed: number, length: number): Uint8Array {
  const out = new Uint8Array(length)
  for (let i = 0; i < length; i++) {
    out[i] = (seed * 31 + i * 7 + (i >>> 8)) & 0xff
  }
  return out
}

export function toBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64')
}

export function makeEntryJson(bytes: Uint8Array, downloadAddress = 0x11004000) {
  return {
    bytes: toBase64(bytes),
    download_address: downloadAddress,
    execution_address: downloadAddress | 1,
    crc32: nodeCrc32(bytes),
  }
}

export const FR8000_UNPROTECT = syntheticBytes(1, 324)
export const FR8000_PROTECT = syntheticBytes(2, 152)

export interface MakePackOptions {
  chipId?: string
  version?: string
  unprotect?: Uint8Array
  protect?: Uint8Array
  ramcode?: Partial<ResourcePackRamcodeJson>
}

export function makePackJson(opts: MakePackOptions = {}): ResourcePackJson {
  return {
    format_version: 1,
    chip_id: opts.chipId ?? 'FR8000',
    chip_name: opts.chipId ?? 'FR8000',
    version: opts.version ?? '1.0.0',
    created_at: '2026-12-18T00:00:00.000Z',
    ramcode: {
      handshake: 'FR8000OK',
      bps_index: 11,
      max_packet_size: 512,
      flash_start_address: 0x10000000,
      flash_support_chip_erase: false,
      flash_unprotect: makeEntryJson(opts.unprotect ?? FR8000_UNPROTECT),
      flash_protect: makeEntryJson(opts.protect ?? FR8000_PROTECT),
      use_ramcode_crc32: false,
      crc32_ramcode: null,
      crc32_ramcode_load_size_address: 0,
      crc32_result_address: 0,
      ...opts.ramcode,
    },
  }
}

export function packToArrayBuffer(pack: unknown): ArrayBuffer {
  const encoded = new TextEncoder().encode(JSON.stringify(pack))
  return encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength) as ArrayBuffer
}
