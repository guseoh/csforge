import { describe, expect, it } from 'vitest'
import { simulateKnapsack1D, solveKnapsack2D } from './dp-table'

describe('0/1 knapsack DP table model (T25)', () => {
  it('matches 2D optimal value across small instances when iterating backward', () => {
    const cases = [
      { capacity: 7, items: [{ name: 'A', weight: 3, value: 4 }, { name: 'B', weight: 4, value: 5 }, { name: 'C', weight: 2, value: 3 }] },
      { capacity: 5, items: [{ name: 'X', weight: 2, value: 6 }, { name: 'Y', weight: 3, value: 10 }, { name: 'Z', weight: 4, value: 12 }] },
      { capacity: 6, items: [{ name: 'I1', weight: 1, value: 1 }, { name: 'I2', weight: 2, value: 5 }, { name: 'I3', weight: 3, value: 7 }] },
    ]
    for (const sample of cases) {
      const ref2D = solveKnapsack2D(sample.capacity, sample.items)
      const backward = simulateKnapsack1D(sample.capacity, sample.items, 'backward')
      expect(backward.finalValue).toBe(ref2D.optimalValue)
    }
  })

  it('demonstrates forward iteration over-counting the same item in 0/1 knapsack', () => {
    const items = [{ name: 'A', weight: 2, value: 5 }, { name: 'B', weight: 4, value: 6 }]
    const backward = simulateKnapsack1D(6, items, 'backward')
    const forward = simulateKnapsack1D(6, items, 'forward')
    expect(backward.finalValue).toBe(11) // A + B
    expect(forward.finalValue).toBe(15) // A reused 3 times!
  })
})
