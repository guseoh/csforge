import type { CpuPolicy } from '../contracts/v2'

export interface CpuJobInput {
  id: string
  burst: number
  arrival?: number
  priority?: number
}

export interface CpuSlice {
  jobId: string
  start: number
  end: number
}

export interface CpuJobMetrics {
  id: string
  arrival: number
  burst: number
  priority: number
  firstRun: number
  finish: number
  turnaround: number
  waiting: number
  response: number
}

export interface CpuScheduleResult {
  policy: CpuPolicy
  quantum: number
  slices: CpuSlice[]
  jobs: CpuJobMetrics[]
  totalTime: number
  avgWaiting: number
  avgResponse: number
  avgTurnaround: number
  contextSwitches: number
}

interface InternalJob {
  id: string
  order: number
  arrival: number
  burst: number
  priority: number
  remaining: number
  firstRun: number | null
  finish: number
}

export function simulateCpuScheduling(
  inputs: CpuJobInput[],
  policy: CpuPolicy,
  quantum: number,
): CpuScheduleResult {
  const safeQuantum = Math.max(1, Math.floor(quantum))
  const jobs: InternalJob[] = inputs.map((job, order) => ({
    id: job.id,
    order,
    arrival: job.arrival ?? 0,
    burst: Math.max(1, Math.floor(job.burst)),
    priority: job.priority ?? order + 1,
    remaining: Math.max(1, Math.floor(job.burst)),
    firstRun: null,
    finish: 0,
  }))

  const slices: CpuSlice[] = []
  let time = 0

  if (policy === 'RR') {
    const sorted = [...jobs].sort((a, b) => a.arrival - b.arrival || a.order - b.order)
    const queue: InternalJob[] = []
    let nextIdx = 0

    const enqueueArrivals = (upTo: number) => {
      while (nextIdx < sorted.length && sorted[nextIdx].arrival <= upTo) {
        queue.push(sorted[nextIdx])
        nextIdx++
      }
    }

    enqueueArrivals(0)
    while (queue.length > 0 || nextIdx < sorted.length) {
      if (queue.length === 0) {
        time = sorted[nextIdx].arrival
        enqueueArrivals(time)
      }
      const current = queue.shift()!
      if (current.firstRun === null) current.firstRun = time
      const run = Math.min(safeQuantum, current.remaining)
      const start = time
      time += run
      current.remaining -= run
      slices.push({ jobId: current.id, start, end: time })
      enqueueArrivals(time)
      if (current.remaining > 0) {
        queue.push(current)
      } else {
        current.finish = time
      }
    }
  } else {
    const remaining = new Set(jobs)
    while (remaining.size > 0) {
      const ready = [...remaining].filter((job) => job.arrival <= time)
      if (ready.length === 0) {
        time = Math.min(...[...remaining].map((job) => job.arrival))
        continue
      }
      ready.sort((a, b) => {
        if (policy === 'SJF') return a.burst - b.burst || a.arrival - b.arrival || a.order - b.order
        if (policy === 'PRIORITY') return a.priority - b.priority || a.arrival - b.arrival || a.order - b.order
        return a.arrival - b.arrival || a.order - b.order
      })
      const chosen = ready[0]
      chosen.firstRun = time
      const start = time
      time += chosen.burst
      chosen.remaining = 0
      chosen.finish = time
      slices.push({ jobId: chosen.id, start, end: time })
      remaining.delete(chosen)
    }
  }

  let contextSwitches = 0
  for (let i = 1; i < slices.length; i++) {
    if (slices[i].jobId !== slices[i - 1].jobId) contextSwitches++
  }

  const metrics: CpuJobMetrics[] = jobs.map((job) => {
    const turnaround = job.finish - job.arrival
    const waiting = turnaround - job.burst
    const response = (job.firstRun ?? job.arrival) - job.arrival
    return {
      id: job.id,
      arrival: job.arrival,
      burst: job.burst,
      priority: job.priority,
      firstRun: job.firstRun ?? job.arrival,
      finish: job.finish,
      turnaround,
      waiting,
      response,
    }
  })

  const count = Math.max(1, metrics.length)
  const avg = (sum: number) => Math.round((sum / count) * 100) / 100

  return {
    policy,
    quantum: safeQuantum,
    slices,
    jobs: metrics,
    totalTime: time,
    avgWaiting: avg(metrics.reduce((acc, m) => acc + m.waiting, 0)),
    avgResponse: avg(metrics.reduce((acc, m) => acc + m.response, 0)),
    avgTurnaround: avg(metrics.reduce((acc, m) => acc + m.turnaround, 0)),
    contextSwitches,
  }
}
