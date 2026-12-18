// @vitest-environment node
// 引擎跑在模块 worker 里（没有 DOM）。jsdom 环境会替换全局的 Array/Uint8Array 等构造器，
// 让跨 WASM 边界的对象变成跨 realm 对象而触发引擎 panic，这里用 node 环境才与真实运行时一致。
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { initSync, WasmEngine } from '../src/wasm/pkg/freqchip_engine'
import { toWasmEvent, fromWasmEffects } from '../src/workers/wasmPayload'
import { parseResourcePack } from '../src/services/resourcePack'
import type { BurnConfig, EngineEffect, EngineEvent, RamcodeBundle } from '../src/contracts'
import {
  FR8000_UNPROTECT,
  makePackJson,
  packToArrayBuffer,
  syntheticBytes,
} from './helpers/resourcePackFixtures'

// 真实 WASM 引擎的黄金测试：走 worker 用的同一条序列化边界（wasmPayload），
// 用解析器产出的真实 RamcodeBundle 驱动，断言总线上会出现的字节。
// npm run test 固定在应用根目录执行
const WASM_PATH = resolve(process.cwd(), 'src/wasm/pkg/freqchip_engine_bg.wasm')

beforeAll(() => {
  let bytes: Buffer
  try {
    bytes = readFileSync(WASM_PATH)
  } catch {
    throw new Error(`未找到 WASM 引擎：${WASM_PATH}，请先运行 npm run rust:build`)
  }
  initSync({ module: new WebAssembly.Module(bytes) })
})

const FIRMWARE = syntheticBytes(5, 1024)

function ascii(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

function hex(text: string): Uint8Array {
  return new Uint8Array(text.split(/\s+/).filter(Boolean).map(b => parseInt(b, 16)))
}

function step(engine: InstanceType<typeof WasmEngine>, event: EngineEvent): EngineEffect[] {
  return fromWasmEffects(engine.handle_event(toWasmEvent(event)))
}

function writes(effects: EngineEffect[]) {
  return effects.filter(e => e.type === 'TransportWrite').map(e => (e as { bytes: Uint8Array }).bytes)
}

// 与 Rust protocol/codec.rs 的 encode() 对应：opcode + 地址(LE u32) + 长度(LE u16) + 数据
function decodePacket(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return {
    opcode: bytes[0],
    address: view.getUint32(1, true),
    length: view.getUint16(5, true),
    data: bytes.slice(7),
  }
}

function ramcodeFromPack(opts: Parameters<typeof makePackJson>[0] = {}): RamcodeBundle {
  return parseResourcePack(packToArrayBuffer(makePackJson(opts))).ramcode
}

function configFor(ramcode: RamcodeBundle): BurnConfig {
  return {
    chip_id: 'FR8000',
    baud_rate_index: ramcode.bps_index,
    firmware_start_address: ramcode.flash_start_address,
    chip_erase: false,
    erase_length: FIRMWARE.length,
    auto_restart: false,
    ramcode,
  }
}

describe('WASM engine boundary with a real ramcode bundle', () => {
  it('accepts a Start event whose ramcode bytes are nested Uint8Arrays', () => {
    const engine = new WasmEngine()

    const effects = step(engine, { type: 'Start', config: configFor(ramcodeFromPack()), firmware_data: FIRMWARE })

    expect(effects.map(e => e.type)).toEqual(['OperationEvent', 'OperationEvent', 'ArmTimer'])
    expect(effects[0]).toEqual({ type: 'OperationEvent', event: { kind: 'StepChange', step: 'Handshake' } })
    expect(effects[1]).toEqual({
      type: 'OperationEvent',
      event: { kind: 'Log', level: 'info', message: '开始烧录 FR8000 芯片' },
    })
  })

  it('answers the banner with the pack handshake, then GetType and the baud change', () => {
    const engine = new WasmEngine()
    step(engine, { type: 'Start', config: configFor(ramcodeFromPack()), firmware_data: FIRMWARE })

    const afterBanner = step(engine, { type: 'RxBytes', bytes: ascii('freqchip') })
    expect(writes(afterBanner)).toHaveLength(1)
    expect(new TextDecoder().decode(writes(afterBanner)[0])).toBe('FR8000OK')

    const afterOk = step(engine, { type: 'RxBytes', bytes: ascii('ok') })
    expect(afterOk).toContainEqual({ type: 'OperationEvent', event: { kind: 'StepChange', step: 'StorageStatus' } })
    expect(decodePacket(writes(afterOk)[0])).toMatchObject({ opcode: 0x00, address: 0, length: 0 })

    const afterType = step(engine, { type: 'RxBytes', bytes: hex('01 01 00 00 00 00 00') })
    expect(afterType).toContainEqual({ type: 'OperationEvent', event: { kind: 'StepChange', step: 'BaudChange' } })
    expect(writes(afterType)[0]).toEqual(hex('12 0b 00 00 00 00 00'))

    const afterBaudAck = step(engine, { type: 'RxBytes', bytes: hex('13 01 00 00 00 00 00') })
    expect(afterBaudAck).toContainEqual({ type: 'ReconfigureSerial', request_id: expect.any(Number), baud_rate: 921600 })
  })

  // 走完 握手 → ok → GetType 应答 → 切波特率 ACK，引擎停在 WaitingForReconfigure
  function handshake(config: BurnConfig) {
    const engine = new WasmEngine()
    step(engine, { type: 'Start', config, firmware_data: FIRMWARE })
    step(engine, { type: 'RxBytes', bytes: ascii('freqchip') })
    step(engine, { type: 'RxBytes', bytes: ascii('ok') })
    step(engine, { type: 'RxBytes', bytes: hex('01 01 00 00 00 00 00') })
    step(engine, { type: 'RxBytes', bytes: hex('13 01 00 00 00 00 00') })
    return engine
  }

  it('sends the unprotect ramcode to its download address and then executes it', () => {
    const engine = handshake(configFor(ramcodeFromPack()))

    const afterReconfigure = step(engine, { type: 'Reconfigured' })
    expect(afterReconfigure).toContainEqual({
      type: 'OperationEvent',
      event: { kind: 'StepChange', step: 'FlashUnprotect' },
    })
    expect(writes(afterReconfigure)).toHaveLength(1)
    expect(decodePacket(writes(afterReconfigure)[0])).toEqual({
      opcode: 0x04,
      address: 0x11004000,
      length: 324,
      data: FR8000_UNPROTECT,
    })

    const afterWriteAck = step(engine, { type: 'RxBytes', bytes: hex('05 00 00 00 00 00 00') })
    expect(writes(afterWriteAck)).toHaveLength(1)
    expect(decodePacket(writes(afterWriteAck)[0])).toEqual({
      opcode: 0x15,
      address: 0x11004001,
      length: 0,
      data: new Uint8Array(0),
    })
  })

  it('chunks a ramcode longer than max_packet_size across consecutive addresses', () => {
    const longRamcode = syntheticBytes(3, 1200)
    const engine = handshake(configFor(ramcodeFromPack({ unprotect: longRamcode })))

    const first = decodePacket(writes(step(engine, { type: 'Reconfigured' }))[0])
    expect(first).toMatchObject({ opcode: 0x04, address: 0x11004000, length: 512 })
    expect(first.data).toEqual(longRamcode.slice(0, 512))

    const second = decodePacket(writes(step(engine, { type: 'RxBytes', bytes: hex('05 00 00 00 00 00 00') }))[0])
    expect(second).toMatchObject({ opcode: 0x04, address: 0x11004200, length: 512 })
    expect(second.data).toEqual(longRamcode.slice(512, 1024))

    const third = decodePacket(writes(step(engine, { type: 'RxBytes', bytes: hex('05 00 00 00 00 00 00') }))[0])
    expect(third).toMatchObject({ opcode: 0x04, address: 0x11004400, length: 176 })
    expect(third.data).toEqual(longRamcode.slice(1024))

    const execute = decodePacket(writes(step(engine, { type: 'RxBytes', bytes: hex('05 00 00 00 00 00 00') }))[0])
    expect(execute).toMatchObject({ opcode: 0x15, address: 0x11004001, length: 0 })
  })
})
