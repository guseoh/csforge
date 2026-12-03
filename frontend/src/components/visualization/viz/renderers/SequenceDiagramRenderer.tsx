import { useState } from 'react'
import type { SequenceDiagramV2, VizTone } from '../contracts/v2'

const LANE_WIDTH = 168
const LANE_GAP = 16
const HEADER_HEIGHT = 48
const STEP_HEIGHT = 54
const PADDING_X = 24
const PADDING_Y = 16

function toneVar(tone?: VizTone): string {
  switch (tone) {
    case 'primary':
      return 'var(--viz-primary-stroke)'
    case 'success':
      return 'var(--viz-success-stroke)'
    case 'warning':
      return 'var(--viz-warning-stroke)'
    case 'danger':
      return 'var(--viz-danger-stroke)'
    default:
      return 'var(--viz-neutral-stroke)'
  }
}

export function SequenceDiagramRenderer({ data }: { data: SequenceDiagramV2 }) {
  const { participants, steps } = data.params
  const [stepMode, setStepMode] = useState(false)
  const [activeStep, setActiveStep] = useState(0)

  const laneIndex = new Map(participants.map((p, idx) => [p.id, idx]))
  const totalWidth = PADDING_X * 2 + participants.length * LANE_WIDTH + Math.max(0, participants.length - 1) * LANE_GAP
  const totalHeight = PADDING_Y * 2 + HEADER_HEIGHT + steps.length * STEP_HEIGHT + 24

  const laneCenterX = (index: number) => PADDING_X + index * (LANE_WIDTH + LANE_GAP) + LANE_WIDTH / 2
  const currentStep = steps[activeStep]

  return (
    <div className="sim-v2-body viz-diagram-shell">
      <div className="sim-controls-row viz-diagram-toolbar">
        <button
          type="button"
          className={`sim-chip ${!stepMode ? 'active' : ''}`}
          aria-pressed={!stepMode}
          onClick={() => setStepMode(false)}
        >
          전체 보기
        </button>
        <button
          type="button"
          className={`sim-chip ${stepMode ? 'active' : ''}`}
          aria-pressed={stepMode}
          onClick={() => setStepMode(true)}
        >
          단계별 보기
        </button>
        {stepMode && (
          <div className="sim-step-bar">
            <button
              type="button"
              className="sim-chip"
              disabled={activeStep === 0}
              onClick={() => setActiveStep((s) => Math.max(0, s - 1))}
            >
              이전
            </button>
            <span className="viz-step-counter">{activeStep + 1} / {steps.length}</span>
            <button
              type="button"
              className="sim-chip"
              disabled={activeStep >= steps.length - 1}
              onClick={() => setActiveStep((s) => Math.min(steps.length - 1, s + 1))}
            >
              다음
            </button>
          </div>
        )}
      </div>

      <div className="viz-svg-scroll" tabIndex={0} aria-label={`${data.title} 시퀀스 다이어그램`}>
        <svg
          className="viz-sequence-svg"
          viewBox={`0 0 ${totalWidth} ${totalHeight}`}
          width={totalWidth}
          height={totalHeight}
          role="img"
          aria-label={data.title}
        >
          <defs>
            {(['neutral', 'primary', 'success', 'warning', 'danger'] as VizTone[]).map((tone) => (
              <marker
                key={tone}
                id={`seq-arrow-${tone}`}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill={toneVar(tone)} />
              </marker>
            ))}
          </defs>

          {participants.map((p, idx) => {
            const x = PADDING_X + idx * (LANE_WIDTH + LANE_GAP)
            const cx = laneCenterX(idx)
            const tone = p.tone ?? 'neutral'
            return (
              <g key={p.id}>
                <line
                  x1={cx}
                  y1={PADDING_Y + HEADER_HEIGHT}
                  x2={cx}
                  y2={totalHeight - PADDING_Y}
                  stroke="var(--viz-lifeline)"
                  strokeWidth="1.5"
                  strokeDasharray="5 5"
                />
                <rect
                  x={x}
                  y={PADDING_Y}
                  width={LANE_WIDTH}
                  height={HEADER_HEIGHT}
                  rx="10"
                  className={`viz-svg-box tone-${tone}`}
                />
                <text x={cx} y={PADDING_Y + (p.role ? 20 : 28)} textAnchor="middle" className="viz-svg-title">
                  {p.label}
                </text>
                {p.role && (
                  <text x={cx} y={PADDING_Y + 37} textAnchor="middle" className="viz-svg-sub">
                    {p.role}
                  </text>
                )}
              </g>
            )
          })}

          {steps.map((step, idx) => {
            const fromIdx = laneIndex.get(step.from) ?? 0
            const toIdx = laneIndex.get(step.to) ?? 0
            const y = PADDING_Y + HEADER_HEIGHT + 28 + idx * STEP_HEIGHT
            const x1 = laneCenterX(fromIdx)
            const x2 = laneCenterX(toIdx)
            const tone = step.tone ?? (step.kind === 'response' ? 'success' : 'primary')
            const isDimmed = stepMode && idx > activeStep
            const isCurrent = stepMode && idx === activeStep
            const isDashed = step.kind === 'response' || step.kind === 'async'
            const isSelf = fromIdx === toIdx || step.kind === 'self'

            return (
              <g
                key={`${step.from}-${step.to}-${idx}`}
                className={`viz-seq-step ${isDimmed ? 'is-dimmed' : ''} ${isCurrent ? 'is-current' : ''}`}
                onClick={() => {
                  setStepMode(true)
                  setActiveStep(idx)
                }}
              >
                {isSelf ? (
                  <>
                    <path
                      d={`M ${x1} ${y - 8} H ${x1 + 52} V ${y + 12} H ${x1 + 4}`}
                      fill="none"
                      stroke={toneVar(tone)}
                      strokeWidth={isCurrent ? 2.5 : 1.75}
                      strokeDasharray={isDashed ? '6 4' : undefined}
                      markerEnd={`url(#seq-arrow-${tone})`}
                    />
                    <text x={x1 + 58} y={y + 4} textAnchor="start" className="viz-svg-step-label">
                      {idx + 1}. {step.label}
                    </text>
                  </>
                ) : (
                  <>
                    <line
                      x1={x1}
                      y1={y}
                      x2={x2 + (x2 > x1 ? -4 : 4)}
                      y2={y}
                      stroke={toneVar(tone)}
                      strokeWidth={isCurrent ? 2.5 : 1.75}
                      strokeDasharray={isDashed ? '6 4' : undefined}
                      markerEnd={`url(#seq-arrow-${tone})`}
                    />
                    <rect
                      x={Math.min(x1, x2) + Math.abs(x2 - x1) / 2 - 84}
                      y={y - 22}
                      width={168}
                      height={18}
                      rx="4"
                      className="viz-svg-label-bg"
                    />
                    <text
                      x={(x1 + x2) / 2}
                      y={y - 9}
                      textAnchor="middle"
                      className="viz-svg-step-label"
                    >
                      {idx + 1}. {step.label}
                    </text>
                  </>
                )}
              </g>
            )
          })}
        </svg>
      </div>

      {stepMode && currentStep ? (
        <div className={`viz-detail-banner tone-${currentStep.tone ?? 'primary'}`} role="status">
          <strong>{activeStep + 1}단계 · {currentStep.label}</strong>
          {currentStep.detail && <p>{currentStep.detail}</p>}
        </div>
      ) : (
        steps.some((s) => s.detail) && (
          <ol className="viz-step-notes">
            {steps.map((step, idx) => (
              <li key={idx} className={`viz-step-note tone-${step.tone ?? 'neutral'}`}>
                <span className="viz-num-badge">{idx + 1}</span>
                <div>
                  <strong>{step.label}</strong>
                  {step.detail && <span> — {step.detail}</span>}
                </div>
              </li>
            ))}
          </ol>
        )
      )}
    </div>
  )
}
