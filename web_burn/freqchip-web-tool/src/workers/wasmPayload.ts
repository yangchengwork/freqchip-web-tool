import type { EngineEvent, EngineEffect } from '../contracts'

// JS 与 WASM 之间的序列化边界。单独成函数，以便用真实 WASM 做黄金测试（tests/wasmBoundary.test.ts）。
export function toWasmEvent(event: EngineEvent): unknown {
  const payload: Record<string, unknown> = { ...(event as unknown as Record<string, unknown>) }
  if (payload.bytes instanceof Uint8Array) {
    payload.bytes = Array.from(payload.bytes)
  }
  if (payload.firmware_data instanceof Uint8Array) {
    payload.firmware_data = Array.from(payload.firmware_data)
  }
  return payload
}

export function fromWasmEffects(rawEffects: unknown): EngineEffect[] {
  return (rawEffects as Array<Record<string, unknown>>).map(raw => {
    const effect: Record<string, unknown> = { ...raw }
    if (Array.isArray(effect.bytes)) {
      effect.bytes = new Uint8Array(effect.bytes as number[])
    }
    return effect as EngineEffect
  })
}
