import type { LearningStatus } from '../lib/learning-api'

const STATUS_LABELS: Record<LearningStatus, string> = {
  UNSEEN: '미학습',
  LEARNING: '학습 중',
  COMPLETED: '완료',
  REVIEW_NEEDED: '복습 필요',
}

const STATUS_MARKS: Record<LearningStatus, string> = {
  UNSEEN: '○',
  LEARNING: '◐',
  COMPLETED: '✓',
  REVIEW_NEEDED: '!',
}

/** One glyph per learning status with an accessible name, replacing the duplicated text label and pill. */
export function StatusIcon({ status }: { status: LearningStatus }) {
  return (
    <span className={`status-icon status-icon-${status.toLowerCase()}`} role="img" aria-label={STATUS_LABELS[status]} title={STATUS_LABELS[status]}>
      {STATUS_MARKS[status]}
    </span>
  )
}
