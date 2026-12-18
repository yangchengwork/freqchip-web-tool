import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import 'fake-indexeddb/auto'
// jsdom 的 File 没有 arrayBuffer()，测试里用 Node 自带的
import { File } from 'node:buffer'
import { db } from '../src/db'
import { resourcePackageService, ResourcePackageService } from '../src/services/resourcePackage'
import { ResourcePackError, parseResourcePack } from '../src/services/resourcePack'
import {
  FR8000_PROTECT,
  FR8000_UNPROTECT,
  makeEntryJson,
  makePackJson,
  packToArrayBuffer,
  syntheticBytes,
} from './helpers/resourcePackFixtures'

function expectPackError(fn: () => unknown, code: string) {
  let caught: unknown
  try {
    fn()
  } catch (err) {
    caught = err
  }
  expect(caught).toBeInstanceOf(ResourcePackError)
  expect((caught as ResourcePackError).code).toBe(code)
}

describe('parseResourcePack', () => {
  it('parses a valid pack into a ramcode bundle', () => {
    const pack = makePackJson()

    const parsed = parseResourcePack(packToArrayBuffer(pack), 'FR8000')

    expect(parsed.chipId).toBe('FR8000')
    expect(parsed.chipName).toBe('FR8000')
    expect(parsed.version).toBe('1.0.0')
    expect(parsed.ramcode.handshake).toBe('FR8000OK')
    expect(parsed.ramcode.bps_index).toBe(11)
    expect(parsed.ramcode.max_packet_size).toBe(512)
    expect(parsed.ramcode.flash_start_address).toBe(0x10000000)
    expect(parsed.ramcode.flash_support_chip_erase).toBe(false)
    expect(parsed.ramcode.use_ramcode_crc32).toBe(false)
    expect(parsed.ramcode.crc32_ramcode).toBeNull()
    expect(parsed.ramcode.crc32_ramcode_load_size_address).toBe(0)
    expect(parsed.ramcode.crc32_result_address).toBe(0)

    const unprotect = parsed.ramcode.flash_unprotect
    expect(unprotect.bytes).toBeInstanceOf(Uint8Array)
    expect(Array.from(unprotect.bytes)).toEqual(Array.from(FR8000_UNPROTECT))
    expect(unprotect.download_address).toBe(0x11004000)
    expect(unprotect.execution_address).toBe(0x11004001)
    expect(unprotect.crc32).toBe(makeEntryJson(FR8000_UNPROTECT).crc32)

    const protect = parsed.ramcode.flash_protect
    expect(Array.from(protect.bytes)).toEqual(Array.from(FR8000_PROTECT))
    expect(protect.download_address).toBe(0x11004000)
  })

  it('accepts a JSON string as well as an ArrayBuffer', () => {
    const pack = makePackJson()
    expect(parseResourcePack(JSON.stringify(pack)).chipId).toBe('FR8000')
  })

  it('tolerates a missing version and the optional crc32-ramcode fields', () => {
    const pack = makePackJson()
    delete (pack as { version?: string }).version
    delete (pack.ramcode as Record<string, unknown>).use_ramcode_crc32
    delete (pack.ramcode as Record<string, unknown>).crc32_ramcode
    delete (pack.ramcode as Record<string, unknown>).crc32_ramcode_load_size_address
    delete (pack.ramcode as Record<string, unknown>).crc32_result_address

    const parsed = parseResourcePack(JSON.stringify(pack))

    expect(parsed.version).toBe('0.0.0')
    expect(parsed.ramcode.use_ramcode_crc32).toBe(false)
    expect(parsed.ramcode.crc32_ramcode).toBeNull()
  })

  it('rejects content that is not JSON', () => {
    expectPackError(() => parseResourcePack('hello'), 'not-json')
    expectPackError(() => parseResourcePack(new ArrayBuffer(324)), 'not-json')
    expectPackError(() => parseResourcePack(JSON.stringify([1, 2, 3])), 'not-json')
    // 库里被破坏的记录：data 已不是 ArrayBuffer
    expectPackError(() => parseResourcePack({} as unknown as ArrayBuffer), 'not-json')
  })

  it('rejects an unsupported format version', () => {
    const pack = makePackJson()
    pack.format_version = 2
    expectPackError(() => parseResourcePack(JSON.stringify(pack)), 'unsupported-format')
  })

  it('rejects a pack for a different chip when one is expected', () => {
    const pack = makePackJson({ chipId: 'FR303x' })
    expectPackError(() => parseResourcePack(JSON.stringify(pack), 'FR8000'), 'chip-mismatch')
    expect(parseResourcePack(JSON.stringify(pack)).chipId).toBe('FR303x')
  })

  it('rejects a ramcode entry whose CRC32 does not match', () => {
    const pack = makePackJson()
    // >>> 0：保持无符号，否则 ^= 会得到负数而变成"字段非法"
    pack.ramcode.flash_unprotect.crc32 = (pack.ramcode.flash_unprotect.crc32 ^ 0xffff) >>> 0
    expectPackError(() => parseResourcePack(JSON.stringify(pack)), 'crc-mismatch')
  })

  it('rejects a tampered ramcode entry even when the CRC32 field is left alone', () => {
    const pack = makePackJson({ unprotect: syntheticBytes(1, 324) })
    // 同长度但内容不同的另一份 ramcode
    pack.ramcode.flash_unprotect.bytes = Buffer.from(syntheticBytes(9, 324)).toString('base64')
    expectPackError(() => parseResourcePack(JSON.stringify(pack)), 'crc-mismatch')
  })

  it('rejects an empty ramcode entry', () => {
    const pack = makePackJson()
    pack.ramcode.flash_protect.bytes = ''
    expectPackError(() => parseResourcePack(JSON.stringify(pack)), 'empty-ramcode')
  })

  it('rejects an execution address without the Thumb bit', () => {
    const pack = makePackJson()
    pack.ramcode.flash_unprotect.execution_address = 0x11004000
    expectPackError(() => parseResourcePack(JSON.stringify(pack)), 'invalid-field')
  })

  it('rejects an out-of-range baud index', () => {
    const pack = makePackJson()
    pack.ramcode.bps_index = 14
    expectPackError(() => parseResourcePack(JSON.stringify(pack)), 'invalid-field')
  })

  it('rejects a zero packet size', () => {
    const pack = makePackJson()
    pack.ramcode.max_packet_size = 0
    expectPackError(() => parseResourcePack(JSON.stringify(pack)), 'invalid-field')
  })

  it('rejects invalid base64', () => {
    const pack = makePackJson()
    pack.ramcode.flash_unprotect.bytes = 'not*base64!!'
    expectPackError(() => parseResourcePack(JSON.stringify(pack)), 'invalid-base64')
  })

  it('rejects a missing ramcode section', () => {
    expectPackError(() => parseResourcePack(JSON.stringify({ format_version: 1, chip_id: 'FR8000' })), 'invalid-field')
  })

  it('validates the optional crc32 ramcode entry too', () => {
    const pack = makePackJson({ ramcode: { crc32_ramcode: makeEntryJson(syntheticBytes(3, 64)) } })
    expect(parseResourcePack(JSON.stringify(pack)).ramcode.crc32_ramcode).not.toBeNull()

    const entry = pack.ramcode.crc32_ramcode!
    entry.crc32 = (entry.crc32 ^ 1) >>> 0
    expectPackError(() => parseResourcePack(JSON.stringify(pack)), 'crc-mismatch')
  })
})

describe('ResourcePackageService.importFromFile', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('takes chip and version from the pack content, not the file name', async () => {
    const file = new File([packToArrayBuffer(makePackJson({ version: '2.3.4' }))], 'whatever.json', {
      type: 'application/json',
    })

    const result = await resourcePackageService.importFromFile(file)

    expect(result.chipId).toBe('FR8000')
    expect(result.version).toBe('2.3.4')
    expect(result.wasDuplicate).toBe(false)

    const list = await resourcePackageService.list()
    expect(list).toHaveLength(1)
    expect(list[0].chipId).toBe('FR8000')
    expect(list[0].version).toBe('2.3.4')
    expect(list[0].source).toBe('file-import')
  })

  it('refuses a file that is not a pack and stores nothing', async () => {
    const file = new File([new TextEncoder().encode('this is not a pack')], 'FR8000_v1.0.0.bin')

    await expect(resourcePackageService.importFromFile(file)).rejects.toBeInstanceOf(ResourcePackError)

    expect(await resourcePackageService.list()).toHaveLength(0)
  })

  it('reports a duplicate pack by SHA-256', async () => {
    const data = packToArrayBuffer(makePackJson())
    await resourcePackageService.importFromFile(new File([data], 'a.json'))
    const second = await resourcePackageService.importFromFile(new File([data], 'b.json'))

    expect(second.wasDuplicate).toBe(true)
    expect(await resourcePackageService.list()).toHaveLength(1)
  })

  it('importFromUrl goes through the same validation and storage path', async () => {
    const fetchSpy = vi.fn(async () => new Response(packToArrayBuffer(makePackJson({ version: '9.9.9' })), { status: 200 }))
    vi.stubGlobal('fetch', fetchSpy)

    const result = await new ResourcePackageService().importFromUrl('/resource-packs/fr8000.json')

    expect(fetchSpy).toHaveBeenCalledWith('/resource-packs/fr8000.json')
    expect(result.chipId).toBe('FR8000')
    expect(result.version).toBe('9.9.9')
    const list = await resourcePackageService.list()
    expect(list[0].source).toBe('/resource-packs/fr8000.json')
  })
})
