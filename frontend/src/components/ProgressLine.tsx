/**
 * Two-tier progress: completed concepts, then concepts that are started but not completed.
 * "Started" includes completed ones, so a topic in progress no longer reads as 0%.
 */
export function ProgressLine({ total, started, completed, label, showLegend = false }: {
  total: number
  started: number
  completed: number
  label: string
  showLegend?: boolean
}) {
  const percent = (value: number) => (total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0)
  const completedPercent = percent(completed)
  const startedPercent = Math.max(completedPercent, percent(started))
  return (
    <span className="progress-line-wrap">
      <span className="progress-line" role="img" aria-label={`${label}: 완료 ${completed}/${total}, 읽는 중 포함 ${started}/${total}`}>
        <span className="progress-line-started" style={{ width: `${startedPercent}%` }} />
        <span className="progress-line-completed" style={{ width: `${completedPercent}%` }} />
      </span>
      {showLegend && (
        <span className="progress-line-legend" aria-hidden="true">
          <span className="legend-completed">완료 {completedPercent}%</span>
          <span className="legend-started">읽는 중 포함 {startedPercent}%</span>
        </span>
      )}
    </span>
  )
}
