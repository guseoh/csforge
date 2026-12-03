import type { ArchitectureDiagramV2 } from '../contracts/v2'

export function ArchitectureDiagramRenderer({ data }: { data: ArchitectureDiagramV2 }) {
  const { layers, flows } = data.params
  const labelById = new Map<string, string>()
  for (const layer of layers) {
    labelById.set(layer.id, layer.title)
    for (const node of layer.nodes) {
      labelById.set(node.id, node.label)
    }
  }

  return (
    <div className="sim-v2-body viz-diagram-shell">
      <div className="viz-arch-layers">
        {layers.map((layer, idx) => (
          <div key={layer.id} className="viz-arch-layer-wrap">
            <section className={`viz-arch-layer tone-${layer.tone ?? 'neutral'}`} aria-label={layer.title}>
              <header className="viz-arch-layer-head">
                <strong>{layer.title}</strong>
                {layer.subtitle && <span>{layer.subtitle}</span>}
              </header>
              <div className="viz-arch-nodes">
                {layer.nodes.map((node) => (
                  <div key={node.id} className={`viz-arch-node tone-${node.tone ?? layer.tone ?? 'neutral'}`}>
                    <div className="viz-arch-node-head">
                      <strong>{node.label}</strong>
                      {node.badge && <span className="viz-pill-badge">{node.badge}</span>}
                    </div>
                    {node.detail && <p>{node.detail}</p>}
                  </div>
                ))}
              </div>
            </section>
            {idx < layers.length - 1 && (
              <div className="viz-arch-connector" aria-hidden="true">↓</div>
            )}
          </div>
        ))}
      </div>

      {flows && flows.length > 0 && (
        <div className="viz-arch-flows" aria-label="핵심 연결 흐름">
          {flows.map((flow, idx) => (
            <div key={`${flow.from}-${flow.to}-${idx}`} className={`viz-arch-flow-pill tone-${flow.tone ?? 'primary'}`}>
              <span className="viz-flow-endpoint">{labelById.get(flow.from) ?? flow.from}</span>
              <span className="viz-flow-arrow" aria-hidden="true">→</span>
              <span className="viz-flow-endpoint">{labelById.get(flow.to) ?? flow.to}</span>
              {flow.label && <span className="viz-flow-label">{flow.label}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
