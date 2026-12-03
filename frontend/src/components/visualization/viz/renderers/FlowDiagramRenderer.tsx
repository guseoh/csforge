import type { FlowDiagramV2 } from '../contracts/v2'

export function FlowDiagramRenderer({ data }: { data: FlowDiagramV2 }) {
  const { steps, direction = 'horizontal' } = data.params

  return (
    <div className="sim-v2-body viz-diagram-shell" role="region" aria-label={data.title}>
      <ol className={`viz-flow-list is-${direction}`}>
        {steps.map((step, idx) => (
          <li key={step.id} className="viz-flow-item">
            <div className={`viz-flow-card tone-${step.tone ?? 'neutral'}`}>
              <div className="viz-flow-card-head">
                <span className="viz-num-badge">{idx + 1}</span>
                <strong>{step.label}</strong>
                {step.badge && <span className="viz-pill-badge">{step.badge}</span>}
              </div>
              {step.detail && <p className="viz-flow-detail">{step.detail}</p>}
              {step.branches && step.branches.length > 0 && (
                <div className="viz-flow-branches">
                  {step.branches.map((branch, bIdx) => (
                    <div key={bIdx} className={`viz-flow-branch tone-${branch.tone ?? 'neutral'}`}>
                      <div className="viz-flow-branch-head">
                        {branch.condition && <span className="viz-branch-cond">{branch.condition}</span>}
                        <strong>{branch.label}</strong>
                      </div>
                      {branch.detail && <small>{branch.detail}</small>}
                    </div>
                  ))}
                </div>
              )}
            </div>
            {idx < steps.length - 1 && (
              <div className="viz-flow-arrow-sep" aria-hidden="true">
                {direction === 'horizontal' ? '→' : '↓'}
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}
