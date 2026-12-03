import { useState } from 'react'
import type { IsolationLevelsV2 } from '../contracts/v2'
import { getIsolationScenario, ISOLATION_LEVEL_LABELS } from '../models/isolation-levels'

export function IsolationLevelsRenderer({ data }: { data: IsolationLevelsV2 }) {
  const spec = getIsolationScenario(data.params.scenario)
  const [leftLevel, rightLevel] = data.params.levels
  const [stepIndex, setStepIndex] = useState(spec.steps.length - 1)

  const visibleSteps = spec.steps.slice(0, stepIndex + 1)

  return (
    <div className="sim-v2-body sim-isolation">
      <div className="sim-step-bar">
        <button type="button" className="secondary-button" disabled={stepIndex === 0} onClick={() => setStepIndex((i) => Math.max(0, i - 1))}>이전 시점</button>
        <span className="helper-text">시점 {stepIndex + 1} / {spec.steps.length} · {spec.label}</span>
        <button type="button" className="secondary-button" disabled={stepIndex >= spec.steps.length - 1} onClick={() => setStepIndex((i) => Math.min(spec.steps.length - 1, i + 1))}>다음 시점</button>
      </div>

      <div className="sim-compare-columns" role="region" aria-label="격리 수준 동시 비교">
        {[leftLevel, rightLevel].map((level) => (
          <section className="sim-compare-col" key={level}>
            <header className="sim-compare-col-head">
              <strong>{ISOLATION_LEVEL_LABELS[level]}</strong>
              <span className={`sim-anomaly-badge${spec.anomalyOccurred[level] ? ' occurred' : ' prevented'}`}>
                {spec.anomalyOccurred[level] ? '이상 현상 발생' : '방지됨'}
              </span>
            </header>
            <ol className="sim-timeline-steps">
              {visibleSteps.map((step) => (
                <li key={step.step} className={`sim-timeline-step actor-${step.actor.toLowerCase()}`}>
                  <div className="sim-timeline-sql">
                    <span className="sim-actor-badge">{step.actor}</span>
                    <code>{step.sql}</code>
                  </div>
                  <p>{step.outcomes[level]}</p>
                </li>
              ))}
            </ol>
            {stepIndex === spec.steps.length - 1 && (
              <p className="sim-verdict" role="status">{spec.verdict[level]}</p>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}
