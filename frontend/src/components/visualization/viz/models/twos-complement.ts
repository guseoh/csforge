export interface TwosComplementAddition {
  a: number
  b: number
  aBits: number[]
  bBits: number[]
  sumBits: number[]
  signedResult: number
  unsignedResult: number
  mathematicalSum: number
  signedOverflow: boolean
  carryOut: number
  carryIntoSign: number
}

export const BIT_WEIGHTS_8 = [-128, 64, 32, 16, 8, 4, 2, 1] as const

export function clampSigned8(value: number): number {
  return Math.max(-128, Math.min(127, Math.trunc(value)))
}

export function encodeTwosComplement8(value: number): number[] {
  const clamped = clampSigned8(value)
  const unsigned = clamped < 0 ? 256 + clamped : clamped
  const bits: number[] = []
  for (let shift = 7; shift >= 0; shift--) {
    bits.push((unsigned >> shift) & 1)
  }
  return bits
}

export function decodeTwosComplement8(bits: readonly number[]): number {
  let sum = 0
  for (let i = 0; i < 8; i++) {
    sum += (bits[i] ? 1 : 0) * BIT_WEIGHTS_8[i]
  }
  return sum
}

export function decodeUnsigned8(bits: readonly number[]): number {
  let sum = 0
  for (let i = 0; i < 8; i++) {
    sum = (sum << 1) | (bits[i] ? 1 : 0)
  }
  return sum
}

export function toggleBit8(bits: readonly number[], index: number): number[] {
  return bits.map((bit, i) => (i === index ? (bit ? 0 : 1) : bit))
}

export function addTwosComplement8(aInput: number, bInput: number): TwosComplementAddition {
  const a = clampSigned8(aInput)
  const b = clampSigned8(bInput)
  const aBits = encodeTwosComplement8(a)
  const bBits = encodeTwosComplement8(b)
  const sumBits = new Array<number>(8).fill(0)

  let carry = 0
  let carryIntoSign = 0
  for (let i = 7; i >= 0; i--) {
    if (i === 0) carryIntoSign = carry
    const total = aBits[i] + bBits[i] + carry
    sumBits[i] = total & 1
    carry = total >> 1
  }
  const carryOut = carry
  const signedResult = decodeTwosComplement8(sumBits)
  const unsignedResult = decodeUnsigned8(sumBits)
  const mathematicalSum = a + b
  const signedOverflow = carryIntoSign !== carryOut

  return {
    a,
    b,
    aBits,
    bBits,
    sumBits,
    signedResult,
    unsignedResult,
    mathematicalSum,
    signedOverflow,
    carryOut,
    carryIntoSign,
  }
}
