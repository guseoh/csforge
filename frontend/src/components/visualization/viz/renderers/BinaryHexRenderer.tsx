import { useMemo, useState } from 'react'
import type { BinaryHexV2, BinaryHexWidth } from '../contracts/v2'
import { maskValue, toBinaryHexState, toggleBitAt } from '../models/binary-hex'

export function BinaryHexRenderer({ data }: { data: BinaryHexV2 }) {
  const [width, setWidth] = useState<BinaryHexWidth>(data.params.width)
  const [value, setValue] = useState<number>(data.params.initialValue)
  const [hoveredNibble, setHoveredNibble] = useState<number | null>(null)

  const state = useMemo(() => toBinaryHexState(value, width), [value, width])
  const maxVal = width === 8 ? 255 : 65535

  const handleWidthChange = (nextWidth: BinaryHexWidth) => {
    setWidth(nextWidth)
    setValue((prev) => maskValue(prev, nextWidth))
  }

  return (
    <div className="sim-v2-body viz-diagram-shell">
      <div className="sim-controls-row viz-diagram-toolbar">
        <div className="viz-segmented" role="group" aria-label="비트 폭 선택">
          {([8, 16] as BinaryHexWidth[]).map((w) => (
            <button
              key={w}
              type="button"
              className={`sim-chip ${width === w ? 'active' : ''}`}
              aria-pressed={width === w}
              onClick={() => handleWidthChange(w)}
            >
              {w}-bit ({w / 8} byte)
            </button>
          ))}
        </div>

        {data.params.presets && data.params.presets.length > 0 && (
          <div className="sim-preset-buttons" role="group" aria-label="대표 예제">
            {data.params.presets.map((preset, idx) => (
              <button
                key={idx}
                type="button"
                className="sim-chip"
                onClick={() => {
                  const nextW = preset.width ?? width
                  setWidth(nextW)
                  setValue(maskValue(preset.value, nextW))
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
        )}

        <label className="sim-inline-number">
          <span>10진수 (0..{maxVal})</span>
          <input
            type="number"
            min={0}
            max={maxVal}
            value={state.unsigned}
            onChange={(e) => {
              const parsed = Number(e.target.value)
              if (Number.isFinite(parsed)) {
                setValue(maskValue(parsed, width))
              }
            }}
          />
        </label>
      </div>

      <div
        className={`viz-nibble-board cols-${state.nibbles.length}`}
        role="group"
        aria-label="4비트 니블과 16진수 대응"
      >
        {state.nibbles.map((nibble) => {
          const isHighlighted = hoveredNibble === nibble.index
          return (
            <div
              key={nibble.index}
              className={`viz-nibble-card ${isHighlighted ? 'is-hovered' : ''}`}
              onMouseEnter={() => setHoveredNibble(nibble.index)}
              onMouseLeave={() => setHoveredNibble(null)}
            >
              <div className="viz-nibble-bits">
                {nibble.bits.map((bit) => (
                  <button
                    key={bit.bitPos}
                    type="button"
                    className={`sim-bit-cell viz-nibble-bit ${bit.value === 1 ? 'is-one' : ''} ${bit.bitPos === width - 1 ? 'is-sign' : ''}`}
                    aria-pressed={bit.value === 1}
                    aria-label={`비트 ${bit.bitPos} (니블 가중치 ${bit.nibbleWeight}): 현재 ${bit.value}`}
                    onFocus={() => setHoveredNibble(nibble.index)}
                    onBlur={() => setHoveredNibble(null)}
                    onClick={() => setValue((prev) => toggleBitAt(prev, width, bit.bitPos))}
                  >
                    <small>{bit.nibbleWeight}</small>
                    <strong>{bit.value}</strong>
                  </button>
                ))}
              </div>
              <div className="viz-nibble-bracket" aria-hidden="true" />
              <div className="viz-nibble-hex-row">
                <span className="viz-nibble-calc">
                  {nibble.activeWeights.length > 0 ? `${nibble.activeWeights.join('+')} = ${nibble.nibbleValue}` : '0'}
                </span>
                <strong className="viz-nibble-hex-digit">{nibble.hexDigit}</strong>
              </div>
            </div>
          )
        })}
      </div>

      <div className="viz-interpret-grid" role="status" aria-live="polite">
        <div className="viz-interpret-card tone-primary">
          <span>16진수 표기 ({state.width}-bit · {state.byteCount} byte)</span>
          <strong>{state.hexString}</strong>
          <small>2진수: {state.binaryGrouped}</small>
        </div>
        <div className="viz-interpret-card tone-success">
          <span>부호 없는 정수 (Unsigned)</span>
          <strong>{state.unsigned.toLocaleString('en-US')}</strong>
          <small>범위: 0 ~ {maxVal.toLocaleString('en-US')}</small>
        </div>
        <div className={`viz-interpret-card ${state.isNegativeSigned ? 'tone-warning' : 'tone-neutral'}`}>
          <span>2의 보수 부호 있는 정수 (Signed)</span>
          <strong>{state.signed.toLocaleString('en-US')}</strong>
          <small>{state.isNegativeSigned ? '최상위 비트(MSB)=1 → 음수로 해석' : '최상위 비트(MSB)=0 → 양수/0으로 해석'}</small>
        </div>
      </div>
    </div>
  )
}
