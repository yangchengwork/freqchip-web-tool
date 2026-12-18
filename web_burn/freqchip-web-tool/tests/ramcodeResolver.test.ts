import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import 'fake-indexeddb/auto'
import { db } from '../src/db'
import { resourcePackageRepo } from '../src/db/repositories/resourcePackage'
import { resolveRamcodeBundle } from '../src/services/resourcePackage'
import {
  FR8000_PROTECT,
  FR8000_UNPROTECT,
  makeEntryJson,
  makePackJson,
  packToArrayBuffer,
} from './helpers/resourcePackFixtures'

function enableBuiltinPacks() {
  vi.stubEnv('VITE_RESOURCE_PACKS', '1')
}

function stubFetch(...responses: Array<Response | (() => Promise<Response>)>) {
  const fetchSpy = vi.fn(async () => {
    const next = responses.shift()
    if (!next) throw new Error('unexpected fetch call')
    return typeof next === 'function' ? next() : next
  })
  vi.stubGlobal('fetch', fetchSpy)
  return fetchSpy
}

describe('resolveRamcodeBundle', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('returns none when nothing is imported and the build ships no built-in packs', async () => {
    const fetchSpy = stubFetch()

    const result = await resolveRamcodeBundle('FR8000')

    expect(result.source).toBe('none')
    expect(result.ramcode).toBeNull()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('uses an imported pack and turns it into a ramcode bundle', async () => {
    const pack = makePackJson()
    await resourcePackageRepo.add('FR8000', pack.version!, 'sha1', packToArrayBuffer(pack), 'file-import')

    const result = await resolveRamcodeBundle('FR8000')

    expect(result.source).toBe('imported')
    expect(result.version).toBe('1.0.0')
    expect(result.ramcode).not.toBeNull()
    expect(result.ramcode!.handshake).toBe('FR8000OK')
    expect(result.ramcode!.bps_index).toBe(11)
    expect(result.ramcode!.max_packet_size).toBe(512)
    expect(result.ramcode!.flash_start_address).toBe(0x10000000)
    expect(Array.from(result.ramcode!.flash_unprotect.bytes)).toEqual(Array.from(FR8000_UNPROTECT))
    expect(Array.from(result.ramcode!.flash_protect.bytes)).toEqual(Array.from(FR8000_PROTECT))
    expect(result.ramcode!.flash_unprotect.download_address).toBe(0x11004000)
    expect(result.ramcode!.flash_unprotect.execution_address).toBe(0x11004001)
  })

  it('prefers the most recently imported pack', async () => {
    const older = makePackJson({ version: '1.0.0', ramcode: { handshake: 'OLD' } })
    const newer = makePackJson({ version: '1.0.1', ramcode: { handshake: 'NEW' } })
    await resourcePackageRepo.add('FR8000', '1.0.0', 'sha-old', packToArrayBuffer(older), 'file-import')
    // 让两条记录的导入时间有明确先后
    await new Promise(resolve => setTimeout(resolve, 10))
    await resourcePackageRepo.add('FR8000', '1.0.1', 'sha-new', packToArrayBuffer(newer), 'file-import')

    const result = await resolveRamcodeBundle('FR8000')

    expect(result.source).toBe('imported')
    expect(result.version).toBe('1.0.1')
    expect(result.ramcode!.handshake).toBe('NEW')
  })

  it('skips an imported record that is not a valid pack (legacy opaque blob)', async () => {
    enableBuiltinPacks()
    stubFetch(new Response(JSON.stringify(makePackJson({ ramcode: { handshake: 'BUILTIN' } })), { status: 200 }))
    // 旧版本按文件名入库的不透明二进制，无法解析
    await resourcePackageRepo.add('FR8000', '1.0.0', 'legacy', new ArrayBuffer(324), 'file-import')

    const result = await resolveRamcodeBundle('FR8000')

    expect(result.source).toBe('builtin')
    expect(result.ramcode!.handshake).toBe('BUILTIN')
  })

  it('does not request a built-in pack unless the build ships them', async () => {
    const fetchSpy = stubFetch()

    await resolveRamcodeBundle('FR8000')

    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('uses the built-in pack when the build ships them and nothing is imported', async () => {
    enableBuiltinPacks()
    const pack = makePackJson()
    const fetchSpy = stubFetch(new Response(JSON.stringify(pack), { status: 200 }))

    const result = await resolveRamcodeBundle('FR8000')

    expect(result.source).toBe('builtin')
    expect(result.version).toBe('1.0.0')
    expect(result.ramcode!.handshake).toBe('FR8000OK')
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(fetchSpy.mock.calls[0][0]).toBe(`${import.meta.env.BASE_URL}resource-packs/fr8000.json`)
  })

  it('never falls back to defaults when the built-in pack is missing', async () => {
    enableBuiltinPacks()
    stubFetch(new Response('Not Found', { status: 404 }))

    const result = await resolveRamcodeBundle('FR8000')

    expect(result.source).toBe('none')
    expect(result.ramcode).toBeNull()
  })

  it('never falls back to defaults when the built-in pack is corrupt', async () => {
    enableBuiltinPacks()
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const pack = makePackJson()
    const broken = { ...pack, ramcode: { ...pack.ramcode, flash_protect: makeEntryJson(FR8000_PROTECT, 0x20000000) } }
    broken.ramcode.flash_protect.crc32 ^= 0xffff
    stubFetch(new Response(JSON.stringify(broken), { status: 200 }))

    const result = await resolveRamcodeBundle('FR8000')

    expect(result.source).toBe('none')
    expect(result.ramcode).toBeNull()
    expect(consoleSpy).toHaveBeenCalled()
  })

  it('never falls back to defaults when the built-in fetch throws', async () => {
    enableBuiltinPacks()
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')))

    const result = await resolveRamcodeBundle('FR8000')

    expect(result.source).toBe('none')
    expect(consoleSpy).toHaveBeenCalled()
  })

  it('prefers an imported pack over the built-in one', async () => {
    enableBuiltinPacks()
    stubFetch(new Response(JSON.stringify(makePackJson({ ramcode: { handshake: 'BUILTIN' } })), { status: 200 }))
    const imported = makePackJson({ ramcode: { handshake: 'IMPORTED' } })
    await resourcePackageRepo.add('FR8000', '1.0.0', 'sha1', packToArrayBuffer(imported), 'file-import')

    const result = await resolveRamcodeBundle('FR8000')

    expect(result.source).toBe('imported')
    expect(result.ramcode!.handshake).toBe('IMPORTED')
  })
})
