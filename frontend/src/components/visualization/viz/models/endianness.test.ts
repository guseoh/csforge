import { describe, expect, it } from 'vitest'
import { buildEndiannessState } from './endianness'

describe('endianness model', () => {
  it('places MSB at lowest address in big-endian and LSB at lowest address in little-endian', () => {
    const state = buildEndiannessState('12345678', 1000)
    expect(state.bitWidth).toBe(32)
    expect(state.bigEndian.map((s) => `${s.address}:${s.byte.hex}`)).toEqual([
      '1000:12',
      '1001:34',
      '1002:56',
      '1003:78',
    ])
    expect(state.littleEndian.map((s) => `${s.address}:${s.byte.hex}`)).toEqual([
      '1000:78',
      '1001:56',
      '1002:34',
      '1003:12',
    ])
  })

  it('handles 16-bit values cleanly', () => {
    const state = buildEndiannessState('0x1A2B', 200)
    expect(state.bitWidth).toBe(16)
    expect(state.bigEndian.map((s) => s.byte.hex)).toEqual(['1A', '2B'])
    expect(state.littleEndian.map((s) => s.byte.hex)).toEqual(['2B', '1A'])
  })
})
