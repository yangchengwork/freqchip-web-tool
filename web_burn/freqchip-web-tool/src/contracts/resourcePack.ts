/**
 * 资源包（JSON）线上格式，字段名与 Rust `resource::package::ResourcePackage` 一致。
 *
 * 包内只放 ramcode 二进制（base64）及其下载/执行地址，由 scripts/build-resource-packs.js
 * 从厂商工具产物生成；仓库与公开站点默认不携带任何 .json 包文件。
 */
export const RESOURCE_PACK_FORMAT_VERSION = 1

export interface ResourcePackEntryJson {
  /** ramcode 二进制，base64 */
  bytes: string
  download_address: number
  execution_address: number
  /** `bytes` 的 CRC-32（IEEE 802.3，与 Rust crc32.rs 同参） */
  crc32: number
}

export interface ResourcePackRamcodeJson {
  handshake: string
  bps_index: number
  max_packet_size: number
  flash_start_address: number
  flash_support_chip_erase: boolean
  flash_unprotect: ResourcePackEntryJson
  flash_protect: ResourcePackEntryJson
  use_ramcode_crc32?: boolean
  crc32_ramcode?: ResourcePackEntryJson | null
  crc32_ramcode_load_size_address?: number
  crc32_result_address?: number
}

export interface ResourcePackJson {
  format_version: number
  chip_id: string
  chip_name: string
  /** 资源包版本，供本地库展示；Rust 结构体没有这个字段，可省略 */
  version?: string
  created_at: string
  ramcode: ResourcePackRamcodeJson
}
