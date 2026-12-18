// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { crc32 as nodeCrc32 } from 'node:zlib'
import {
  buildResourcePack,
  crc32 as scriptCrc32,
  sha256Hex,
  validateResourcePack,
} from '../scripts/lib/resource-pack.js'
import { parseResourcePack } from '../src/services/resourcePack'
import { FR8000_PROTECT, FR8000_UNPROTECT, syntheticBytes } from './helpers/resourcePackFixtures'

// 生成脚本与前端解析器的往返：脚本产出的包必须能被 parseResourcePack 原样读回。
// 全程使用合成字节，仓库里不放任何真实 ramcode。

const SCRIPT = resolve(process.cwd(), 'scripts/build-resource-packs.js')

const CHIP = {
  chip_name: 'FR8000',
  version: '1.0.0',
  handshake: 'FR8000OK',
  bps_index: 11,
  max_packet_size: 512,
  flash_start_address: '0x10000000',
  flash_support_chip_erase: false,
  flash_unprotect: {
    file: 'burner/recipes/flash_unprotect_8000.bin',
    download_address: '0x11004000',
    execution_address: '0x11004001',
  },
  flash_protect: {
    file: 'burner/recipes/flash_protect_8000.bin',
    download_address: '0x11004000',
    execution_address: '0x11004001',
  },
}

function build(overrides: Record<string, unknown> = {}) {
  return buildResourcePack({
    chipId: 'FR8000',
    chip: { ...CHIP, ...overrides },
    unprotect: Buffer.from(FR8000_UNPROTECT),
    protect: Buffer.from(FR8000_PROTECT),
    createdAt: '2026-12-18T00:00:00.000Z',
  })
}

describe('scripts/lib/resource-pack.js', () => {
  it('crc32 matches Node zlib.crc32 and the Rust known vector', () => {
    expect(scriptCrc32(Buffer.from('123456789'))).toBe(0xcbf43926)
    for (const bytes of [FR8000_UNPROTECT, FR8000_PROTECT, syntheticBytes(4, 4096)]) {
      expect(scriptCrc32(Buffer.from(bytes))).toBe(nodeCrc32(bytes))
    }
  })

  it('builds a pack the frontend parser reads back byte for byte', () => {
    const pack = build()

    expect(pack.format_version).toBe(1)
    expect(pack.chip_id).toBe('FR8000')
    expect(pack.ramcode.flash_start_address).toBe(0x10000000)
    expect(pack.ramcode.max_packet_size).toBe(512)
    expect(pack.ramcode.use_ramcode_crc32).toBe(false)
    expect(pack.ramcode.crc32_ramcode).toBeNull()

    const parsed = parseResourcePack(JSON.stringify(pack), 'FR8000')
    expect(Array.from(parsed.ramcode.flash_unprotect.bytes)).toEqual(Array.from(FR8000_UNPROTECT))
    expect(Array.from(parsed.ramcode.flash_protect.bytes)).toEqual(Array.from(FR8000_PROTECT))
    expect(parsed.ramcode.flash_unprotect).toMatchObject({
      download_address: 0x11004000,
      execution_address: 0x11004001,
      crc32: nodeCrc32(FR8000_UNPROTECT),
    })
    expect(parsed.version).toBe('1.0.0')
    expect(validateResourcePack(pack)).toEqual([])
  })

  it('is deterministic for the same inputs', () => {
    expect(JSON.stringify(build())).toBe(JSON.stringify(build()))
  })

  it('accepts a source whose SHA-256 matches the pinned value', () => {
    const pack = build({
      flash_unprotect: { ...CHIP.flash_unprotect, sha256: sha256Hex(Buffer.from(FR8000_UNPROTECT)).toUpperCase() },
    })
    expect(validateResourcePack(pack)).toEqual([])
  })

  it('refuses a source whose SHA-256 differs from the pinned value', () => {
    const pinned = { ...CHIP.flash_unprotect, sha256: '0'.repeat(64) }
    expect(() => build({ flash_unprotect: pinned })).toThrow(/SHA-256/)
  })

  it('refuses an execution address without the Thumb bit and malformed addresses', () => {
    expect(() => build({ flash_unprotect: { ...CHIP.flash_unprotect, execution_address: '0x11004000' } })).toThrow(/最低位/)
    expect(() => build({ flash_start_address: 'nothex' })).toThrow(/flash_start_address/)
    expect(() => build({ flash_start_address: 0x100000000 })).toThrow(/flash_start_address/)
  })

  it('validateResourcePack reports a corrupted entry', () => {
    const pack = build()
    pack.ramcode.flash_protect.crc32 = (pack.ramcode.flash_protect.crc32 ^ 0xffff) >>> 0
    pack.ramcode.bps_index = 14
    const problems = validateResourcePack(pack)
    expect(problems).toHaveLength(2)
    expect(problems).toEqual(
      expect.arrayContaining([expect.stringMatching(/flash_protect CRC32/), expect.stringMatching(/bps_index/)]),
    )
  })
})

describe('scripts/build-resource-packs.js (CLI)', () => {
  let tmp: string

  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'freqchip-packs-'))
  })

  it('generates a pack from a firmware root into the output directory', () => {
    const fwRoot = join(tmp, 'fw')
    const outDir = join(tmp, 'out')
    mkdirSync(join(fwRoot, 'burner/recipes'), { recursive: true })
    writeFileSync(join(fwRoot, CHIP.flash_unprotect.file), Buffer.from(FR8000_UNPROTECT))
    writeFileSync(join(fwRoot, CHIP.flash_protect.file), Buffer.from(FR8000_PROTECT))
    const configPath = join(tmp, 'sources.json')
    writeFileSync(configPath, JSON.stringify({ chips: { FR8000: CHIP } }))

    execFileSync(process.execPath, [SCRIPT, '--root', fwRoot, '--config', configPath, '--out', outDir], {
      encoding: 'utf-8',
    })

    const outPath = join(outDir, 'fr8000.json')
    const raw = readFileSync(outPath, 'utf-8')
    expect(raw.endsWith('\n')).toBe(true)
    const parsed = parseResourcePack(raw, 'FR8000')
    expect(Array.from(parsed.ramcode.flash_unprotect.bytes)).toEqual(Array.from(FR8000_UNPROTECT))
    expect(parsed.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })

  it('fails with a clear message when a source file is missing', () => {
    const fwRoot = join(tmp, 'empty-fw')
    mkdirSync(fwRoot)
    const configPath = join(tmp, 'sources.json')
    writeFileSync(configPath, JSON.stringify({ chips: { FR8000: CHIP } }))

    expect(() =>
      execFileSync(process.execPath, [SCRIPT, '--root', fwRoot, '--config', configPath, '--out', join(tmp, 'out')], {
        encoding: 'utf-8',
        stdio: 'pipe',
      }),
    ).toThrow(/找不到|ENOENT|flash_unprotect_8000\.bin/)
  })

  afterEach(() => {
    rmSync(tmp, { recursive: true, force: true })
  })
})
