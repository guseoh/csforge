import { useState } from 'react'
import type { StateMachineDiagramV2 } from '../contracts/v2'

export function StateMachineDiagramRenderer({ data }: { data: StateMachineDiagramV2 }) {
  const { states, transitions } = data.params
  const initialState = states.find((s) => s.initial)?.id ?? states[0].id
  const [currentId, setCurrentId] = useState(initialState)
  const [lastTransition, setLastTransition] = useState<string | null>(null)

  const stateById = new Map(states.map((s) => [s.id, s]))
  const currentState = stateById.get(currentId) ?? states[0]
  const outgoing = transitions.filter((t) => t.from === currentId)
  const reachableTargets = new Set(outgoing.map((t) => t.to))

  return (
    <div className="sim-v2-body viz-diagram-shell">
      <div className="sim-controls-row viz-diagram-toolbar">
        <span className="viz-toolbar-hint">상태를 클릭하거나 전이 버튼을 눌러 흐름을 탐색하세요.</span>
        <button
          type="button"
          className="sim-chip"
          onClick={() => {
            setCurrentId(initialState)
            setLastTransition(null)
          }}
        >
          초기 상태로
        </button>
      </div>

      <div className="viz-state-grid" role="group" aria-label={`${data.title} 상태 목록`}>
        {states.map((state) => {
          const isCurrent = state.id === currentId
          const isReachable = !isCurrent && reachableTargets.has(state.id)
          return (
            <button
              key={state.id}
              type="button"
              className={`viz-state-node tone-${state.tone ?? 'neutral'} ${isCurrent ? 'is-current' : ''} ${isReachable ? 'is-reachable' : ''}`}
              aria-pressed={isCurrent}
              onClick={() => {
                setCurrentId(state.id)
                setLastTransition(null)
              }}
            >
              <div className="viz-state-node-head">
                <strong>{state.label}</strong>
                {state.initial && <span className="viz-pill-badge">시작</span>}
                {state.terminal && <span className="viz-pill-badge">종료</span>}
              </div>
              {state.description && <p>{state.description}</p>}
            </button>
          )
        })}
      </div>

      <div className={`viz-detail-banner tone-${currentState.tone ?? 'primary'}`} role="status">
        <strong>현재 상태: {currentState.label}</strong>
        {lastTransition && <span className="viz-last-transition">직전 전이: {lastTransition}</span>}
        {currentState.description && <p>{currentState.description}</p>}
      </div>

      <div className="viz-transition-panel">
        <div className="viz-transition-heading">현재 상태에서 가능한 전이 ({outgoing.length})</div>
        {outgoing.length === 0 ? (
          <p className="viz-muted-note">종료 상태이거나 더 이상 나가는 전이가 없습니다.</p>
        ) : (
          <div className="viz-transition-list">
            {outgoing.map((t, idx) => {
              const target = stateById.get(t.to)
              return (
                <button
                  key={`${t.from}-${t.to}-${idx}`}
                  type="button"
                  className={`viz-transition-btn tone-${t.tone ?? 'primary'}`}
                  onClick={() => {
                    setCurrentId(t.to)
                    setLastTransition(`${currentState.label} → ${target?.label ?? t.to} (${t.trigger})`)
                  }}
                >
                  <span className="viz-transition-trigger">{t.trigger}</span>
                  <span className="viz-transition-target">→ {target?.label ?? t.to}</span>
                  {t.detail && <small>{t.detail}</small>}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
