import { classifyReviewTiming } from './review-timing'
import type { ReviewScheduleStatus, WrongNoteAttempt } from './wrong-note-api'

const MS_PER_DAY = 24 * 60 * 60 * 1000

/** Format a due timestamp relative to now (e.g. "68일 지남", "오늘 도래", "3일 뒤"). */
export function formatRelativeDue(dueAt: string, now = Date.now()) {
  const diffMs = new Date(dueAt).getTime() - now
  if (Number.isNaN(diffMs)) return '날짜 확인 필요'
  if (diffMs < 0) {
    const overdueDays = Math.floor(Math.abs(diffMs) / MS_PER_DAY)
    return overdueDays >= 1 ? `${overdueDays}일 지남` : '기한 지남'
  }
  const remainingDays = Math.ceil(diffMs / MS_PER_DAY)
  return remainingDays >= 1 ? `${remainingDays}일 뒤` : '오늘 도래'
}

/** Display schedule state without treating a missing due date as mastery. */
export function wrongNoteReviewLabel(status: ReviewScheduleStatus | null, dueAt: string | null, now = Date.now()) {
  if (status === 'MASTERED') return '복습 완료'
  if (status !== 'SCHEDULED' || !dueAt) return status === 'SCHEDULED' ? '복습 날짜 확인 필요' : '복습 일정 없음'
  const timing = classifyReviewTiming(dueAt, status, now)
  if (timing === 'OVERDUE') {
    const relative = formatRelativeDue(dueAt, now)
    return relative === '기한 지남' ? '기한 지남' : `기한 지남 · ${relative}`
  }
  if (timing === 'DUE_NOW') return '오늘 도래'
  return `복습 예정 · ${formatRelativeDue(dueAt, now)}`
}

/** A pending self-check is not a finalized wrong or correct answer. */
export function wrongNoteAttemptOutcome(attempt: Pick<WrongNoteAttempt, 'gradingStatus' | 'correct'>) {
  if (attempt.gradingStatus === 'SELF_CHECK_REQUIRED') return '자기채점 대기'
  if (attempt.gradingStatus === 'UNANSWERED') return '미답변'
  if (attempt.correct === true) return '정답'
  if (attempt.correct === false) return '오답'
  return '판정 확인 필요'
}

export function wrongNoteAttemptAnswer(attempt: Pick<WrongNoteAttempt, 'selectedChoiceKey' | 'answerText'>) {
  if (attempt.selectedChoiceKey) return `선택한 답: ${attempt.selectedChoiceKey}`
  if (attempt.answerText?.trim()) return `작성한 답: ${attempt.answerText.trim()}`
  return '답안 미입력'
}
