import type { ReactNode } from 'react'
import { useSessionMutation } from '../lib/use-session-mutation'
import { useNavigate } from '@tanstack/react-router'
import { practiceQuestion } from '../lib/quiz-api'
import { useIdempotencyKey } from '../lib/use-idempotency-key'

/** 공개 문제를 한 문항 퀴즈로 시작하는 액션이다. */
export function QuestionPracticeAction({ questionId, title }: { questionId: number; title?: ReactNode }) {
  const navigate = useNavigate()
  const creationRequest = useIdempotencyKey()
  const practiceMutation = useSessionMutation({
    mutationFn: (id: number) => practiceQuestion(
      id,
      creationRequest.requestIdFor({ operation: 'question-practice', questionId: id }),
    ),
    onSuccess: (quiz) => {
      creationRequest.clear()
      void navigate({ to: '/quiz/$quizId', params: { quizId: String(quiz.quizId) } })
    },
  })

  const start = () => practiceMutation.mutate(questionId)
  const { isPending, isError } = practiceMutation

  return (
    <>
      {title ? (
        <h2>
          <button className="search-result-title" type="button" title="문제 풀기" disabled={isPending} onClick={start}>
            {isPending ? '준비 중…' : title}
          </button>
        </h2>
      ) : (
        <button className="primary-button" type="button" disabled={isPending} onClick={start}>
          {isPending ? '준비 중…' : '문제 풀기'}
        </button>
      )}
      {isError && (
        <span className="helper-text error-text" role="status">문제를 시작하지 못했습니다. 다시 시도해 주세요.</span>
      )}
    </>
  )
}
