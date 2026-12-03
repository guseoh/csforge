import { useMemo, useState } from 'react'
import type { CacheEvictionV2, CachePolicy } from '../contracts/v2'
import { simulateCacheEviction } from '../models/cache-eviction'

export function CacheEvictionRenderer({ data }: { data: CacheEvictionV2 }) {
  const { policies, sequence } = data.params
  const [policy, setPolicy] = useState<CachePolicy>(data.params.defaultPolicy ?? policies[0])
  const [capacity, setCapacity] = useState<number>(data.params.capacity)
  const [stepIdx, setStepIdx] = useState<number>(0)

  const snapshots = useMemo(
    () => simulateCacheEviction(sequence, capacity, policy),
    [sequence, capacity, policy],
  )
  const safeStep = Math.min(stepIdx, snapshots.length - 1)
  const current = snapshots[safeStep]
  const totalAccesses = safeStep + 1
  const hitRate = Math.round((current.hitsSoFar / totalAccesses) * 100)

  return (
    <div className="sim-v2-body viz-diagram-shell" role="region" aria-label={data.title}>
      <div className="sim-controls-row viz-diagram-toolbar">
        <div className="viz-segmented" role="group" aria-label="캐시 교체 정책">
          {policies.map((p) => (
            <button
              key={p}
              type="button"
              className={`sim-chip ${policy === p ? 'active' : ''}`}
              aria-pressed={policy === p}
              onClick={() => setPolicy(p)}
            >
              {p}
            </button>
          ))}
        </div>

        <label className="sim-slider-control">
          <span>캐시 슬롯: <strong>{capacity}</strong></span>
          <input
            type="range"
            min={2}
            max={6}
            value={capacity}
            onChange={(e) => setCapacity(Number(e.target.value))}
          />
        </label>

        <div className="sim-step-bar">
          <button
            type="button"
            className="sim-chip"
            disabled={safeStep === 0}
            onClick={() => setStepIdx((s) => Math.max(0, s - 1))}
          >
            이전
          </button>
          <span className="viz-step-counter">{safeStep + 1} / {snapshots.length}</span>
          <button
            type="button"
            className="sim-chip"
            disabled={safeStep >= snapshots.length - 1}
            onClick={() => setStepIdx((s) => Math.min(snapshots.length - 1, s + 1))}
          >
            다음
          </button>
          <button
            type="button"
            className="sim-chip"
            onClick={() => setStepIdx(0)}
          >
            처음으로
          </button>
        </div>
      </div>

      <div className="viz-seq-access-strip" role="group" aria-label="접근 시퀀스">
        {snapshots.map((snap, idx) => (
          <button
            key={idx}
            type="button"
            className={`sim-chip viz-access-chip ${idx === safeStep ? 'active' : ''} ${idx <= safeStep ? (snap.outcome === 'HIT' ? 'tone-success' : 'tone-warning') : ''}`}
            onClick={() => setStepIdx(idx)}
          >
            {snap.accessedKey}
          </button>
        ))}
      </div>

      <div className="viz-cache-slots" aria-label="현재 캐시 슬롯 상태">
        {Array.from({ length: capacity }, (_, idx) => {
          const slot = current.slots[idx]
          const isAccessed = slot?.key === current.accessedKey
          return (
            <div
              key={idx}
              className={`viz-mem-cell ${slot ? (isAccessed ? (current.outcome === 'HIT' ? 'tone-success' : 'tone-primary') : 'tone-neutral') : ''}`}
            >
              <small className="viz-mem-sub">Slot {idx + 1}</small>
              <span className="viz-mem-val">{slot ? slot.key : '—'}</span>
              <small className="viz-mem-sub">
                {slot ? `빈도 ${slot.frequency} · 최근 t=${slot.lastUsedAt + 1}` : '비어 있음'}
              </small>
            </div>
          )
        })}
      </div>

      <div
        className={`viz-detail-banner ${current.outcome === 'HIT' ? 'tone-success' : current.evictedKey ? 'tone-danger' : 'tone-warning'}`}
        role="status"
      >
        <strong>
          t={safeStep + 1} · 키 <code>{current.accessedKey}</code> → {current.outcome === 'HIT' ? 'Cache HIT' : 'Cache MISS'}
          {current.evictedKey ? ` (${policy} 정책으로 ${current.evictedKey} 퇴출)` : ''}
        </strong>
        <p>
          누적 Hit {current.hitsSoFar}회 · Miss {current.missesSoFar}회 · 퇴출 {current.evictionsSoFar}회 · 적중률 {hitRate}%
        </p>
      </div>
    </div>
  )
}
