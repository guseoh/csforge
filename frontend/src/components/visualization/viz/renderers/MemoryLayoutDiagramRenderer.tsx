import type { MemoryLayoutDiagramV2 } from '../contracts/v2'

export function MemoryLayoutDiagramRenderer({ data }: { data: MemoryLayoutDiagramV2 }) {
  const { rows } = data.params

  return (
    <div className="sim-v2-body viz-diagram-shell" role="region" aria-label={data.title}>
      <div className="viz-mem-rows">
        {rows.map((row, rowIdx) => {
          const totalCols = row.cells.reduce((sum, cell) => sum + (cell.span ?? 1), 0)
          return (
            <div key={rowIdx} className="viz-mem-row">
              <div className="viz-mem-row-head">
                <strong>{row.label}</strong>
                {row.annotation && <code className="viz-mem-annotation">{row.annotation}</code>}
              </div>
              <div className="viz-mem-track-scroll" tabIndex={0}>
                <div
                  className="viz-mem-cells"
                  style={{ gridTemplateColumns: `repeat(${totalCols}, minmax(44px, 1fr))` }}
                >
                  {row.cells.map((cell, cIdx) => (
                    <div
                      key={cIdx}
                      className={`viz-mem-cell tone-${cell.tone ?? 'neutral'}`}
                      style={cell.span && cell.span > 1 ? { gridColumn: `span ${cell.span}` } : undefined}
                    >
                      <span className="viz-mem-val">{cell.value}</span>
                      {cell.sublabel && <small className="viz-mem-sub">{cell.sublabel}</small>}
                    </div>
                  ))}
                </div>
                {row.groups && row.groups.length > 0 && (
                  <div
                    className="viz-mem-groups"
                    style={{ gridTemplateColumns: `repeat(${row.cells.length}, minmax(44px, 1fr))` }}
                  >
                    {row.groups.map((group, gIdx) => (
                      <div
                        key={gIdx}
                        className={`viz-mem-group tone-${group.tone ?? 'neutral'}`}
                        style={{ gridColumn: `${group.start + 1} / span ${group.span}` }}
                      >
                        <span>{group.label}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
