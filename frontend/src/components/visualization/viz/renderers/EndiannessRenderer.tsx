import { useMemo, useState } from 'react'
import type { EndiannessV2 } from '../contracts/v2'
import { buildEndiannessState, type MemoryByteSlot } from '../models/endianness'

export function EndiannessRenderer({ data }: { data: EndiannessV2 }) {
  const [hexValue, setHexValue] = useState(data.params.valueHex)
  const [selectedByteIdx, setSelectedByteIdx] = useState<number | null>(0)
  const baseAddress = data.params.baseAddress ?? 1000

  const state = useMemo(() => buildEndiannessState(hexValue, baseAddress), [hexValue, baseAddress])

  const renderMemoryRow = (title: string, subtitle: string, slots: MemoryByteSlot[], toneClass: string) => (
    <section className={`viz-compare-card ${toneClass}`}>
      <header className="viz-compare-card-head">
        <strong>{title}</strong>
        <span className="viz-pill-badge">{subtitle}</span>
      </header>
      <div
        className="viz-mem-cells"
        style={{ gridTemplateColumns: `repeat(${slots.length}, minmax(60px, 1fr))` }}
      >
        {slots.map((slot) => {
          const isSelected = selectedByteIdx === slot.byte.logicalIndex
          return (
            <button
              key={slot.address}
              type="button"
              className={`viz-mem-cell viz-endian-slot tone-${slot.byte.tone} ${isSelected ? 'is-selected' : ''}`}
              aria-pressed={isSelected}
              onMouseEnter={() => setSelectedByteIdx(slot.byte.logicalIndex)}
              onClick={() => setSelectedByteIdx(slot.byte.logicalIndex)}
            >
              <small className="viz-mem-sub">addr {slot.address}</small>
              <span className="viz-mem-val">0x{slot.byte.hex}</span>
              <small className="viz-mem-sub">{slot.byte.role}</small>
            </button>
          )
        })}
      </div>
    </section>
  )

  return (
    <div className="sim-v2-body viz-diagram-shell" role="region" aria-label={data.title}>
      <div className="sim-controls-row viz-diagram-toolbar">
        {data.params.presets && data.params.presets.length > 0 && (
          <div className="sim-preset-buttons" role="group" aria-label="대표 정수 프리셋">
            {data.params.presets.map((preset, idx) => (
              <button
                key={idx}
                type="button"
                className={`sim-chip ${state.normalizedHex === preset.valueHex.toUpperCase() ? 'active' : ''}`}
                onClick={() => setHexValue(preset.valueHex)}
              >
                {preset.label}
              </button>
            ))}
          </div>
        )}
        <code className="viz-mem-annotation">
          0x{state.normalizedHex} ({state.bitWidth}-bit · {state.logicalBytes.length} bytes)
        </code>
      </div>

      <div className="viz-compare-grid cols-2">
        {renderMemoryRow('Big-Endian', '네트워크 바이트 순서 · MSB 먼저', state.bigEndian, 'tone-primary')}
        {renderMemoryRow('Little-Endian', 'x86/ARM 호스트 · LSB 먼저', state.littleEndian, 'tone-warning')}
      </div>

      {selectedByteIdx !== null && state.logicalBytes[selectedByteIdx] && (
        <div className="viz-detail-banner tone-primary" role="status">
          <strong>
            선택한 바이트: 0x{state.logicalBytes[selectedByteIdx].hex} ({state.logicalBytes[selectedByteIdx].role})
          </strong>
          <p>
            Big-Endian에서는 주소 <code>{baseAddress + selectedByteIdx}</code>에,
            Little-Endian에서는 주소 <code>{baseAddress + (state.logicalBytes.length - 1 - selectedByteIdx)}</code>에 저장된다.
          </p>
        </div>
      )}
    </div>
  )
}
