import { useState } from 'react'
import type { CpuPolicy, CpuSchedulingV2 } from '../contracts/v2'
import { simulateCpuScheduling } from '../models/cpu-scheduling'

const POLICY_LABELS: Record<CpuPolicy, string> = {
  FCFS: 'FCFS (선입선출)',
  SJF: 'SJF (최단 작업 우선)',
  RR: 'RR (라운드 로빈)',
  PRIORITY: '우선순위',
}

export function CpuSchedulingRenderer({ data }: { data: CpuSchedulingV2 }) {
  const { params } = data
  const [policy, setPolicy] = useState<CpuPolicy>(params.defaultPolicy ?? params.policies[0])
  const [quantum, setQuantum] = useState(params.quantum.default)
  const [bursts, setBursts] = useState<number[]>(() => params.jobs.map((job) => job.burst))

  const currentJobs = params.jobs.map((job, idx) => ({ ...job, burst: bursts[idx] ?? job.burst }))
  const result = simulateCpuScheduling(currentJobs, policy, quantum)

  const updateBurst = (index: number, value: number) => {
    const clamped = Math.max(1, Math.min(50, Math.trunc(value) || 1))
    setBursts((prev) => prev.map((b, i) => (i === index ? clamped : b)))
  }

  return (
    <div className="sim-v2-body sim-cpu">
      <div className="sim-controls-row" role="group" aria-label="스케줄링 정책 선택">
        {params.policies.map((p) => (
          <button
            key={p}
            type="button"
            className={`sim-chip${policy === p ? ' active' : ''}`}
            aria-pressed={policy === p}
            onClick={() => setPolicy(p)}
          >
            {POLICY_LABELS[p]}
          </button>
        ))}
      </div>

      {policy === 'RR' && (
        <label className="sim-slider-control">
          <span>타임 퀀텀: <strong>{quantum} ms</strong></span>
          <input
            type="range"
            min={params.quantum.min}
            max={params.quantum.max}
            value={quantum}
            onChange={(e) => setQuantum(Number(e.target.value))}
          />
        </label>
      )}

      <div className="sim-job-inputs" aria-label="작업 실행 시간 편집">
        {currentJobs.map((job, idx) => (
          <label className="sim-job-input" key={job.id}>
            <span>작업 {job.id} (ms)</span>
            <input
              type="number"
              min={1}
              max={50}
              value={job.burst}
              onChange={(e) => updateBurst(idx, Number(e.target.value))}
            />
          </label>
        ))}
      </div>

      <div className="sim-gantt" role="img" aria-label={`${POLICY_LABELS[policy]} 간트 차트, 총 ${result.totalTime}ms`}>
        {result.slices.map((slice, idx) => {
          const widthPct = result.totalTime > 0 ? ((slice.end - slice.start) / result.totalTime) * 100 : 0
          const colorIdx = params.jobs.findIndex((j) => j.id === slice.jobId) % 4
          return (
            <div
              key={`${slice.jobId}-${slice.start}-${idx}`}
              className={`sim-gantt-slice tone-${colorIdx}`}
              style={{ width: `${widthPct}%` }}
              title={`${slice.jobId}: ${slice.start}~${slice.end}ms`}
            >
              <strong>{slice.jobId}</strong>
              <small>{slice.start}–{slice.end}</small>
            </div>
          )
        })}
      </div>

      <div className="sim-metrics-grid" role="status">
        <div><span>평균 대기 시간</span><strong>{result.avgWaiting} ms</strong></div>
        <div><span>평균 첫 응답</span><strong>{result.avgResponse} ms</strong></div>
        <div><span>평균 반환 시간</span><strong>{result.avgTurnaround} ms</strong></div>
        <div><span>문맥 전환</span><strong>{result.contextSwitches}회</strong></div>
      </div>

      <table className="sim-table">
        <thead>
          <tr><th>작업</th><th>실행(Burst)</th><th>첫 응답</th><th>대기</th><th>완료</th></tr>
        </thead>
        <tbody>
          {result.jobs.map((job) => (
            <tr key={job.id}>
              <td><strong>{job.id}</strong></td>
              <td>{job.burst} ms</td>
              <td>{job.response} ms</td>
              <td>{job.waiting} ms</td>
              <td>{job.finish} ms</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
