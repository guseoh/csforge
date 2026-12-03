/** Counts shared by quiz results and recent-quiz rows. */
export type QuizScoreCounts = {
  correct: number
  wrong: number
  unanswered: number
  selfCheckPending: number
}

/**
 * Accuracy is correct / (correct + wrong). Unanswered and pending self-checks are listed separately so an
 * abandoned quiz is not read as weak understanding.
 */
export function quizScoreDescription({ correct, wrong, unanswered, selfCheckPending }: QuizScoreCounts) {
  const graded = correct + wrong
  const parts = [graded > 0 ? `판정 ${graded}문항 중 ${correct}개 정답` : '판정된 답 없음']
  if (unanswered > 0) parts.push(`미답변 ${unanswered}개(정확도 제외)`)
  if (selfCheckPending > 0) parts.push(`자기채점 ${selfCheckPending}개 대기`)
  return parts.join(' · ')
}
