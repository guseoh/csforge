import { describe, expect, it } from 'vitest'
import { simulateCpuScheduling } from './cpu-scheduling'

describe('CPU scheduling simulation model (T23)', () => {
  const textbookJobs = [
    { id: 'P1', burst: 24, arrival: 0, priority: 3 },
    { id: 'P2', burst: 3, arrival: 0, priority: 1 },
    { id: 'P3', burst: 3, arrival: 0, priority: 2 },
  ]

  it('matches textbook FCFS average waiting and response times', () => {
    const result = simulateCpuScheduling(textbookJobs, 'FCFS', 4)
    expect(result.avgWaiting).toBe(17)
    expect(result.avgResponse).toBe(17)
    expect(result.totalTime).toBe(30)
  })

  it('matches textbook SJF average waiting time', () => {
    const result = simulateCpuScheduling(textbookJobs, 'SJF', 4)
    // Order: P2(0..3), P3(3..6), P1(6..30) -> waiting: 0, 3, 6 -> avg 3
    expect(result.avgWaiting).toBe(3)
    expect(result.avgResponse).toBe(3)
  })

  it('matches textbook RR (quantum=4) average waiting and response times', () => {
    const result = simulateCpuScheduling(textbookJobs, 'RR', 4)
    // Slices: P1(0..4), P2(4..7), P3(7..10), P1(10..14..30)
    // Waiting: P1=6, P2=4, P3=7 -> avg = 17/3 = 5.67
    // Response: P1=0, P2=4, P3=7 -> avg = 11/3 = 3.67
    expect(result.avgWaiting).toBe(5.67)
    expect(result.avgResponse).toBe(3.67)
    expect(result.contextSwitches).toBe(3)
  })

  it('orders jobs by priority when policy is PRIORITY', () => {
    const result = simulateCpuScheduling(textbookJobs, 'PRIORITY', 4)
    expect(result.slices.map((s) => s.jobId)).toEqual(['P2', 'P3', 'P1'])
    expect(result.avgWaiting).toBe(3)
  })
})
