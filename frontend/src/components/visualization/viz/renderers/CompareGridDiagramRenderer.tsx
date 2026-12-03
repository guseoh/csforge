import type { CompareGridDiagramV2 } from '../contracts/v2'

export function CompareGridDiagramRenderer({ data }: { data: CompareGridDiagramV2 }) {
  const { columns } = data.params

  return (
    <div className="sim-v2-body viz-diagram-shell" role="region" aria-label={data.title}>
      <div className={`viz-compare-grid cols-${columns.length}`}>
        {columns.map((col, idx) => (
          <section key={idx} className={`viz-compare-card tone-${col.tone ?? 'neutral'}`}>
            <header className="viz-compare-card-head">
              <strong>{col.title}</strong>
              {col.badge && <span className="viz-pill-badge">{col.badge}</span>}
            </header>
            {col.summary && <p className="viz-compare-summary">{col.summary}</p>}
            <dl className="viz-compare-items">
              {col.items.map((item, iIdx) => (
                <div key={iIdx} className={`viz-compare-item tone-${item.tone ?? 'neutral'}`}>
                  <dt>{item.label}</dt>
                  <dd>{item.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </div>
  )
}
