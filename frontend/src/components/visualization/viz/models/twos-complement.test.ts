import { describe, expect, it } from 'vitest'
import { addTwosComplement8, decodeTwosComplement8, encodeTwosComplement8, toggleBit8 } from './twos-complement'

describe("8-bit two's complement model (T24)", () => {
  it('round-trips every signed 8-bit integer from -128 to 127', () => {
    for (let value = -128; value <= 127; value++) {
      const bits = encodeTwosComplement8(value)
      expect(bits).toHaveLength(8)
      expect(decodeTwosComplement8(bits)).toBe(value)
    }
  })

  it('detects signed overflow on 127 + 1 and -128 + (-1)', () => {
    const posOverflow = addTwosComplement8(127, 1)
    expect(posOverflow.signedOverflow).toBe(true)
    expect(posOverflow.signedResult).toBe(-128)
    expect(posOverflow.mathematicalSum).toBe(128)

    const negOverflow = addTwosComplement8(-128, -1)
    expect(negOverflow.signedOverflow).toBe(true)
    expect(negOverflow.signedResult).toBe(127)
    expect(negOverflow.mathematicalSum).toBe(-129)

    const normal = addTwosComplement8(50, -20)
    expect(normal.signedOverflow).toBe(false)
    expect(normal.signedResult).toBe(30)
  })

  it('toggles MSB to shift value by 128', () => {
    const zero = encodeTwosComplement8(0)
    expect(decodeTwosComplement8(toggleBit8(zero, 0))).toBe(-128)
  })
})
