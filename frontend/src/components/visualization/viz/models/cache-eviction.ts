import type { CachePolicy } from '../contracts/v2'

export interface CacheSlotSnapshot {
  key: string
  insertedAt: number
  lastUsedAt: number
  frequency: number
}

export interface CacheStepSnapshot {
  stepIndex: number
  accessedKey: string
  outcome: 'HIT' | 'MISS'
  evictedKey: string | null
  slots: CacheSlotSnapshot[]
  hitsSoFar: number
  missesSoFar: number
  evictionsSoFar: number
}

export function simulateCacheEviction(
  sequence: readonly string[],
  capacity: number,
  policy: CachePolicy,
): CacheStepSnapshot[] {
  const cap = Math.max(1, capacity)
  const slots: CacheSlotSnapshot[] = []
  const snapshots: CacheStepSnapshot[] = []
  let hits = 0
  let misses = 0
  let evictions = 0

  for (let i = 0; i < sequence.length; i += 1) {
    const key = sequence[i]
    const existingIdx = slots.findIndex((s) => s.key === key)
    let outcome: 'HIT' | 'MISS' = 'MISS'
    let evictedKey: string | null = null

    if (existingIdx >= 0) {
      outcome = 'HIT'
      hits += 1
      const current = slots[existingIdx]
      slots[existingIdx] = {
        ...current,
        lastUsedAt: i,
        frequency: current.frequency + 1,
      }
    } else {
      misses += 1
      if (slots.length >= cap) {
        const victimIdx = pickVictimIndex(slots, policy)
        evictedKey = slots[victimIdx].key
        slots.splice(victimIdx, 1)
        evictions += 1
      }
      slots.push({
        key,
        insertedAt: i,
        lastUsedAt: i,
        frequency: 1,
      })
    }

    snapshots.push({
      stepIndex: i,
      accessedKey: key,
      outcome,
      evictedKey,
      slots: slots.map((s) => ({ ...s })),
      hitsSoFar: hits,
      missesSoFar: misses,
      evictionsSoFar: evictions,
    })
  }

  return snapshots
}

function pickVictimIndex(slots: readonly CacheSlotSnapshot[], policy: CachePolicy): number {
  let victimIdx = 0
  for (let i = 1; i < slots.length; i += 1) {
    const candidate = slots[i]
    const current = slots[victimIdx]
    if (policy === 'FIFO') {
      if (candidate.insertedAt < current.insertedAt) victimIdx = i
    } else if (policy === 'LRU') {
      if (candidate.lastUsedAt < current.lastUsedAt) victimIdx = i
    } else {
      if (
        candidate.frequency < current.frequency ||
        (candidate.frequency === current.frequency && candidate.lastUsedAt < current.lastUsedAt)
      ) {
        victimIdx = i
      }
    }
  }
  return victimIdx
}
