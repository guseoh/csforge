export interface EndianByte {
  /** Logical byte index where 0 is MSB and length-1 is LSB. */
  logicalIndex: number
  hex: string
  role: string
  tone: 'primary' | 'success' | 'warning' | 'neutral'
}

export interface MemoryByteSlot {
  address: number
  offset: number
  byte: EndianByte
}

export interface EndiannessState {
  normalizedHex: string
  bitWidth: 16 | 32
  logicalBytes: EndianByte[]
  bigEndian: MemoryByteSlot[]
  littleEndian: MemoryByteSlot[]
}

const TONES: readonly ('primary' | 'success' | 'warning' | 'neutral')[] = ['primary', 'neutral', 'success', 'warning']

export function normalizeHex(raw: string): string {
  const cleaned = raw.replace(/^0x/i, '').replace(/[^0-9a-fA-F]/g, '').toUpperCase()
  if (cleaned.length <= 4) {
    return cleaned.padStart(4, '0').slice(-4)
  }
  return cleaned.padStart(8, '0').slice(-8)
}

export function buildEndiannessState(rawHex: string, baseAddress = 1000): EndiannessState {
  const normalizedHex = normalizeHex(rawHex)
  const byteCount = normalizedHex.length / 2
  const bitWidth: 16 | 32 = byteCount === 2 ? 16 : 32
  const logicalBytes: EndianByte[] = []

  for (let i = 0; i < byteCount; i += 1) {
    const hex = normalizedHex.slice(i * 2, i * 2 + 2)
    const role = i === 0 ? 'MSB (최상위)' : i === byteCount - 1 ? 'LSB (최하위)' : `Byte ${byteCount - 1 - i}`
    logicalBytes.push({
      logicalIndex: i,
      hex,
      role,
      tone: i === 0 ? 'primary' : i === byteCount - 1 ? 'warning' : TONES[i % TONES.length],
    })
  }

  const bigEndian: MemoryByteSlot[] = logicalBytes.map((byte, idx) => ({
    address: baseAddress + idx,
    offset: idx,
    byte,
  }))

  const littleEndian: MemoryByteSlot[] = [...logicalBytes].reverse().map((byte, idx) => ({
    address: baseAddress + idx,
    offset: idx,
    byte,
  }))

  return {
    normalizedHex,
    bitWidth,
    logicalBytes,
    bigEndian,
    littleEndian,
  }
}
