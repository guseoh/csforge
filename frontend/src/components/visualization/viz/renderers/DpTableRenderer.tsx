import { useState } from 'react'
import type { DpTableV2 } from '../contracts/v2'
import { simulateKnapsack1D, solveKnapsack2D } from '../models/dp-table'

export function DpTableRenderer({ data }: { data: DpTableV2 }) {
  const { capacity, items } = data.params
  const [direction, setDirection] = useState<'backward' | 'forward'>('backward')
  const [stepIdx, setStepIdx] = useState(0)

  const ref2D = solveKnapsack2D(capacity, items)
  const sim = simulateKnapsack1D(capacity, items, direction)
  const safeIdx = Math.min(stepIdx, Math.max(0, sim.steps.length - 1))
  const current = sim.steps[safeIdx]

  const switchDirection = (next: 'backward' | 'forward') => {
    setDirection(next)
    setStepIdx(0)
  }

  return (
    <div className="sim-v2-body sim-dp">
      <div className="sim-controls-row" role="group" aria-label="갱신 방향 선택">
        <button
          type="button"
          className={`sim-chip${direction === 'backward' ? ' active' : ''}`}
          aria-pressed={direction === 'backward'}
          onClick={() => switchDirection('backward')}
        >
          역방향 (w = {capacity} → weight, 0/1 정답)
        </button>
        <button
          type="button"
          className={`sim-chip${direction === 'forward' ? ' active' : ''}`}
          aria-pressed={direction === 'forward'}
          onClick={() => switchDirection('forward')}
        >
          순방향 (w = weight → {capacity}, 중복 선택 버그)
        </button>
      </div>

      <div className="sim-step-bar">
        <button type="button" className="secondary-button" disabled={safeIdx === 0} onClick={() => setStepIdx((i) => Math.max(0, i - 1))}>이전 단계</button>
        <span className="helper-text">단계 {safeIdx + 1} / {sim.steps.length}</span>
        <button type="button" className="secondary-button" disabled={safeIdx >= sim.steps.length - 1} onClick={() => setStepIdx((i) => Math.min(sim.steps.length - 1, i + 1))}>다음 단계</button>
        <button type="button" className="text-button" onClick={() => setStepIdx(sim.steps.length - 1)}>최종 결과로</button>
      </div>

      {current && (
        <>
          <p className="sim-step-summary" role="status">
            물건 <strong>{current.itemName}</strong> (무게 {current.weight}, 가치 {current.value}) 처리 중:
            {' '}<code>dp[{current.w}] = max({current.prevValue}, dp[{current.readIndex}] + {current.value} = {current.candidateValue})</code>
            {' '}→ <strong>{current.chosenValue}</strong>
          </p>

          <div className="sim-dp-grid" aria-label="1차원 DP 배열 상태">
            {current.rowSnapshot.map((val, w) => {
              const isWrite = w === current.w
              const isRead = w === current.readIndex
              return (
                <div
                  key={w}
                  className={`sim-dp-cell${isWrite ? ' is-write' : ''}${isRead ? ' is-read' : ''}`}
                >
                  <small>w={w}</small>
                  <strong>{val}</strong>
                  {isWrite && <span className="sim-dp-tag">쓰기</span>}
                  {isRead && <span className="sim-dp-tag">읽기</span>}
                </div>
              )
            })}
          </div>
        </>
      )}

      <div className={`sim-overflow-banner${sim.finalValue !== ref2D.optimalValue ? ' is-overflow' : ''}`}>
        <strong>
          현재 방식 최종값: {sim.finalValue} · 2차원 0/1 배낭 정해: {ref2D.optimalValue}
          {sim.finalValue !== ref2D.optimalValue ? ' (같은 물건을 중복 반영함!)' : ' (정해 일치)'}
        </strong>
      </div>
    </div>
  )
}
