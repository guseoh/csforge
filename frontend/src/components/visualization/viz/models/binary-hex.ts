import type { BinaryHexWidth } from '../contracts/v2'

export interface NibbleBit {
  /** Bit index from MSB (width - 1) down to LSB (0). */
  bitPos: number
  value: 0 | 1
  nibbleWeight: 8 | 4 | 2 | 1
}

export interface NibbleGroup {
  index: number
  bits: NibbleBit[]
  nibbleValue: number
  hexDigit: string
  activeWeights: number[]
}

export interface BinaryHexState {
  width: BinaryHexWidth
  byteCount: number
  unsigned: number
  signed: number
  isNegativeSigned: boolean
  hexString: string
  binaryGrouped: string
  nibbles: NibbleGroup[]
}

const NIBBLE_WEIGHTS: readonly (8 | 4 | 2 | 1)[] = [8, 4, 2, 1]

export function maskValue(value: number, width: BinaryHexWidth): number {
  const mask = width === 8 ? 0xff : 0xffff
  return ((Math.trunc(value) % (mask + 1)) + (mask + 1)) & mask
}

export function toggleBitAt(value: number, width: BinaryHexWidth, bitPos: number): number {
  if (bitPos < 0 || bitPos >= width) {
    return maskValue(value, width)
  }
  return maskValue(value ^ (1 << bitPos), width)
}

export function toBinaryHexState(rawValue: number, width: BinaryHexWidth): BinaryHexState {
  const unsigned = maskValue(rawValue, width)
  const signThreshold = width === 8 ? 0x80 : 0x8000
  const modulus = width === 8 ? 0x100 : 0x10000
  const signed = unsigned >= signThreshold ? unsigned - modulus : unsigned
  const nibbleCount = width / 4
  const nibbles: NibbleGroup[] = []

  for (let n = 0; n < nibbleCount; n += 1) {
    const highBitPos = width - 1 - n * 4
    const bits: NibbleBit[] = []
    const activeWeights: number[] = []
    let nibbleValue = 0

    for (let offset = 0; offset < 4; offset += 1) {
      const bitPos = highBitPos - offset
      const bitValue: 0 | 1 = ((unsigned >>> bitPos) & 1) === 1 ? 1 : 0
      const weight = NIBBLE_WEIGHTS[offset]
      bits.push({ bitPos, value: bitValue, nibbleWeight: weight })
      if (bitValue === 1) {
        nibbleValue += weight
        activeWeights.push(weight)
      }
    }

    nibbles.push({
      index: n,
      bits,
      nibbleValue,
      hexDigit: nibbleValue.toString(16).toUpperCase(),
      activeWeights,
    })
  }

  return {
    width,
    byteCount: width / 8,
    unsigned,
    signed,
    isNegativeSigned: signed < 0,
    hexString: `0x${nibbles.map((n) => n.hexDigit).join('')}`,
    binaryGrouped: nibbles.map((n) => n.bits.map((b) => b.value).join('')).join(' '),
    nibbles,
  }
}
