import { describe, expect, it } from 'vitest'
import { quizScoreDescription } from './quiz-score'

describe('quizScoreDescription', () => {
  it('describes accuracy over graded answers and lists unanswered separately', () => {
    expect(quizScoreDescription({ correct: 1, wrong: 1, unanswered: 8, selfCheckPending: 0 })).toBe('판정 2문항 중 1개 정답 · 미답변 8개(정확도 제외)')
    expect(quizScoreDescription({ correct: 2, wrong: 0, unanswered: 1, selfCheckPending: 1 })).toBe('판정 2문항 중 2개 정답 · 미답변 1개(정확도 제외) · 자기채점 1개 대기')
    expect(quizScoreDescription({ correct: 0, wrong: 0, unanswered: 0, selfCheckPending: 2 })).toBe('판정된 답 없음 · 자기채점 2개 대기')
    expect(quizScoreDescription({ correct: 3, wrong: 1, unanswered: 0, selfCheckPending: 0 })).toBe('판정 4문항 중 3개 정답')
  })
})
