import { describe, expect, it } from 'vitest'
import { toBinaryHexState, toggleBitAt } from './binary-hex'

describe('binary-hex model', () => {
  it('converts 0xA7 (8-bit) into nibbles, unsigned 167, and signed -89', () => {
    const state = toBinaryHexState(0xa7, 8)
    expect(state.hexString).toBe('0xA7')
    expect(state.binaryGrouped).toBe('1010 0111')
    expect(state.unsigned).toBe(167)
    expect(state.signed).toBe(-89)
    expect(state.byteCount).toBe(1)
    expect(state.nibbles.map((n) => n.hexDigit)).toEqual(['A', '7'])
    expect(state.nibbles[0].activeWeights).toEqual([8, 2])
    expect(state.nibbles[1].activeWeights).toEqual([4, 2, 1])
  })

  it('distinguishes 0xFF as unsigned 255 vs signed -1 in 8-bit, and positive 255 in 16-bit', () => {
    const s8 = toBinaryHexState(0xff, 8)
    expect(s8.hexString).toBe('0xFF')
    expect(s8.unsigned).toBe(255)
    expect(s8.signed).toBe(-1)

    const s16 = toBinaryHexState(0xff, 16)
    expect(s16.hexString).toBe('0x00FF')
    expect(s16.unsigned).toBe(255)
    expect(s16.signed).toBe(255)
    expect(s16.byteCount).toBe(2)
  })

  it('toggles individual bits accurately across 8-bit and 16-bit widths', () => {
    expect(toggleBitAt(0x03, 8, 7)).toBe(0x83)
    expect(toggleBitAt(0x0003, 16, 15)).toBe(0x8003)
    expect(toggleBitAt(0xa7, 8, 4)).toBe(0xb7)
  })
})
