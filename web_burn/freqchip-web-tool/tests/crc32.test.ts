import { describe, it, expect } from 'vitest'
import { crc32 as nodeCrc32 } from 'node:zlib'
import { crc32 } from '../src/services/crc32'
import { syntheticBytes } from './helpers/resourcePackFixtures'

describe('crc32', () => {
  it('matches the known vector used by the Rust engine', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })

  it('returns 0 for empty input', () => {
    expect(crc32(new Uint8Array(0))).toBe(0)
  })

  it('always returns an unsigned 32-bit number', () => {
    for (let seed = 0; seed < 16; seed++) {
      const value = crc32(syntheticBytes(seed, 64))
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThanOrEqual(0xffffffff)
      expect(Number.isInteger(value)).toBe(true)
    }
  })

  it('matches Node zlib.crc32 on assorted inputs', () => {
    const cases = [
      new Uint8Array(0),
      new Uint8Array([0x00]),
      new Uint8Array([0xff, 0xff, 0xff, 0xff]),
      syntheticBytes(1, 324),
      syntheticBytes(2, 152),
      syntheticBytes(7, 4096),
    ]
    for (const bytes of cases) {
      expect(crc32(bytes)).toBe(nodeCrc32(bytes))
    }
  })
})
