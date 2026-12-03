import { describe, expect, it } from 'vitest'
import { getIsolationScenario } from './isolation-levels'

describe('PostgreSQL isolation levels model (T26)', () => {
  it('matches PostgreSQL observation rules for READ COMMITTED vs REPEATABLE READ', () => {
    const nonRepeatable = getIsolationScenario('non-repeatable-read')
    expect(nonRepeatable.anomalyOccurred.READ_COMMITTED).toBe(true)
    expect(nonRepeatable.anomalyOccurred.REPEATABLE_READ).toBe(false)
    expect(nonRepeatable.anomalyOccurred.SERIALIZABLE).toBe(false)

    const phantom = getIsolationScenario('phantom-read')
    expect(phantom.anomalyOccurred.READ_COMMITTED).toBe(true)
    expect(phantom.anomalyOccurred.REPEATABLE_READ).toBe(false)

    const lostUpdate = getIsolationScenario('lost-update')
    expect(lostUpdate.anomalyOccurred.READ_COMMITTED).toBe(true)
    expect(lostUpdate.anomalyOccurred.REPEATABLE_READ).toBe(false)
    expect(lostUpdate.steps[2].outcomes.REPEATABLE_READ).toContain('40001')
  })
})
