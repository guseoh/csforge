import { useState } from 'react'
import type { TwosComplementV2 } from '../contracts/v2'
import {
  addTwosComplement8,
  BIT_WEIGHTS_8,
  clampSigned8,
  decodeTwosComplement8,
  decodeUnsigned8,
  encodeTwosComplement8,
  toggleBit8,
} from '../models/twos-complement'

export function TwosComplementRenderer({ data }: { data: TwosComplementV2 }) {
  const [bitsA, setBitsA] = useState<number[]>(() => encodeTwosComplement8(data.params.initialA))
  const [valueB, setValueB] = useState<number>(data.params.initialB ?? 1)

  const signedA = decodeTwosComplement8(bitsA)
  const unsignedA = decodeUnsigned8(bitsA)
  const addition = addTwosComplement8(signedA, valueB)

  const setAFromNumber = (raw: number) => {
    if (Number.isNaN(raw)) return
    setBitsA(encodeTwosComplement8(clampSigned8(raw)))
  }

  return (
    <div className="sim-v2-body sim-bits">
      <div className="sim-bits-section">
        <div className="sim-bits-head">
          <label className="sim-inline-number">
            <span>값 A (-128 ~ 127)</span>
            <input
              type="number"
              min={-128}
              max={127}
              value={signedA}
              onChange={(e) => setAFromNumber(Number(e.target.value))}
            />
          </label>
          <span className="helper-text">부호 없음 해석: <strong>{unsignedA}</strong> · 16진수: <code>0x{unsignedA.toString(16).toUpperCase().padStart(2, '0')}</code></span>
        </div>

        <div className="sim-bit-grid" role="group" aria-label="8비트 2의 보수 비트 토글">
          {bitsA.map((bit, idx) => (
            <button
              key={idx}
              type="button"
              className={`sim-bit-cell${bit ? ' is-one' : ''}${idx === 0 ? ' is-sign' : ''}`}
              aria-pressed={bit === 1}
              aria-label={`비트 ${7 - idx} (가중치 ${BIT_WEIGHTS_8[idx]}): 현재 ${bit}`}
              onClick={() => setBitsA((prev) => toggleBit8(prev, idx))}
            >
              <small>{BIT_WEIGHTS_8[idx]}</small>
              <strong>{bit}</strong>
            </button>
          ))}
        </div>
      </div>

      <div className="sim-bits-addition" role="status">
        <div className="sim-bits-head">
          <label className="sim-inline-number">
            <span>더할 값 B</span>
            <input
              type="number"
              min={-128}
              max={127}
              value={valueB}
              onChange={(e) => setValueB(clampSigned8(Number(e.target.value) || 0))}
            />
          </label>
          <div className="sim-preset-buttons">
            <button type="button" className="sim-chip" onClick={() => { setBitsA(encodeTwosComplement8(127)); setValueB(1) }}>127 + 1 (양수 오버플로)</button>
            <button type="button" className="sim-chip" onClick={() => { setBitsA(encodeTwosComplement8(-128)); setValueB(-1) }}>-128 + (-1) (음수 오버플로)</button>
          </div>
        </div>

        <div className={`sim-overflow-banner${addition.signedOverflow ? ' is-overflow' : ''}`}>
          <strong>
            {addition.a} + ({addition.b}) = 8비트 결과 {addition.signedResult}
            {addition.signedOverflow ? ` (부호 오버플로 발생! 수학적 합: ${addition.mathematicalSum})` : ' (정상 범위)'}
          </strong>
          <code>
            {addition.aBits.join('')} + {addition.bBits.join('')} = {addition.sumBits.join('')} (부호비트 올림: in={addition.carryIntoSign}, out={addition.carryOut})
          </code>
        </div>
      </div>
    </div>
  )
}
