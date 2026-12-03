export interface KnapsackItem {
  name: string
  weight: number
  value: number
}

export interface DpUpdateStep {
  itemIndex: number
  itemName: string
  weight: number
  value: number
  w: number
  readIndex: number
  prevValue: number
  candidateValue: number
  chosenValue: number
  updated: boolean
  rowSnapshot: number[]
}

export interface Knapsack2DResult {
  table: number[][]
  optimalValue: number
}

export interface Knapsack1DSimulation {
  direction: 'backward' | 'forward'
  steps: DpUpdateStep[]
  finalRow: number[]
  finalValue: number
}

export function solveKnapsack2D(capacity: number, items: readonly KnapsackItem[]): Knapsack2DResult {
  const table: number[][] = Array.from({ length: items.length + 1 }, () =>
    new Array<number>(capacity + 1).fill(0),
  )
  for (let i = 1; i <= items.length; i++) {
    const { weight, value } = items[i - 1]
    for (let w = 0; w <= capacity; w++) {
      const skip = table[i - 1][w]
      const take = w >= weight ? table[i - 1][w - weight] + value : -1
      table[i][w] = Math.max(skip, take)
    }
  }
  return {
    table,
    optimalValue: table[items.length][capacity],
  }
}

export function simulateKnapsack1D(
  capacity: number,
  items: readonly KnapsackItem[],
  direction: 'backward' | 'forward',
): Knapsack1DSimulation {
  const dp = new Array<number>(capacity + 1).fill(0)
  const steps: DpUpdateStep[] = []

  for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
    const item = items[itemIndex]
    const indices: number[] = []
    if (direction === 'backward') {
      for (let w = capacity; w >= item.weight; w--) indices.push(w)
    } else {
      for (let w = item.weight; w <= capacity; w++) indices.push(w)
    }

    for (const w of indices) {
      const readIndex = w - item.weight
      const prevValue = dp[w]
      const candidateValue = dp[readIndex] + item.value
      const chosenValue = Math.max(prevValue, candidateValue)
      const updated = chosenValue > prevValue
      dp[w] = chosenValue
      steps.push({
        itemIndex,
        itemName: item.name,
        weight: item.weight,
        value: item.value,
        w,
        readIndex,
        prevValue,
        candidateValue,
        chosenValue,
        updated,
        rowSnapshot: [...dp],
      })
    }
  }

  return {
    direction,
    steps,
    finalRow: dp,
    finalValue: dp[capacity],
  }
}
