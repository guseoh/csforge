import { describe, expect, it } from 'vitest'
import { simulateCacheEviction } from './cache-eviction'

describe('cache-eviction model', () => {
  const seq = ['A', 'B', 'A', 'C', 'D', 'A']

  it('evicts least recently used key under LRU (keeps A)', () => {
    const steps = simulateCacheEviction(seq, 2, 'LRU')
    // A(M), B(M), A(H), C(M evicts B), D(M evicts A), A(M evicts C)
    expect(steps[2].outcome).toBe('HIT')
    expect(steps[3].evictedKey).toBe('B')
    expect(steps[4].evictedKey).toBe('A')
  })

  it('evicts oldest inserted key under FIFO even if recently used', () => {
    const steps = simulateCacheEviction(seq, 2, 'FIFO')
    // A(M), B(M), A(H), C(M evicts A because A was inserted first)
    expect(steps[3].evictedKey).toBe('A')
  })

  it('evicts least frequently used key under LFU (tie-breaking by LRU)', () => {
    const steps = simulateCacheEviction(['A', 'A', 'B', 'C', 'A'], 2, 'LFU')
    // A(freq2), B(freq1) -> C evicts B
    expect(steps[3].evictedKey).toBe('B')
    expect(steps[4].outcome).toBe('HIT')
  })
})
