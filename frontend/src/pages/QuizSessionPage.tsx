import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useSessionMutation } from '../lib/use-session-mutation'
import { getSessionGeneration, requireCurrentSession } from '../lib/session-generation'
import { ErrorState, PageSkeleton } from '../components/AsyncStates'
import { MarkdownContent } from '../components/MarkdownContent'
import {
  getQuizSession,
  getQuizResult,
  submitQuiz,
} from '../lib/quiz-api'
import { defaultQuizSearch, formatRemaining } from '../lib/quiz-search'
import { classifyQuizNavigation, quizNavigationLabel } from '../lib/quiz-navigation'
import { emptyQuizDraft, useQuizSessionPersistence } from '../lib/use-quiz-session-persistence'
import { clearAppUpdateSafetySignal, setAppUpdateSafetySignal } from '../lib/app-update-safety'

function questionTypeLabel(type: string) {
  return ({
    MULTIPLE_CHOICE: '객관식',
    SHORT_ANSWER: '단답형',
    DESCRIPTIVE: '서술형',
    SCENARIO: '시나리오',
  } as Record<string, string>)[type] ?? type
}

import { formatQuestionDifficulty } from '../lib/question-difficulty'

function difficultyLabel(difficulty: string) {
  return formatQuestionDifficulty(difficulty)
}

function sourceLabel(source: string) {
  return ({ STANDARD: '일반 문제', WRONG_RETRY: '오답 다시 풀기', REVIEW: '복습' } as Record<string, string>)[source] ?? source
}

function choiceLabel(index: number) {
  return String.fromCharCode(65 + index)
}

/** Keep answer-editing shortcuts inert after submission or timer expiry. */
export function canEditQuizAnswerByShortcut(status: string | undefined, expired: boolean) {
  return status === 'IN_PROGRESS' && !expired
}

/** Allow quiz shortcuts when focus rests on a choice button, while keeping text inputs and other controls safe. */
export function shouldIgnoreQuizShortcutTarget(target: EventTarget | null, key: string) {
  const element = target instanceof HTMLElement ? target : null
  if (!element) return false
  if (element.closest('input, textarea, select, a, summary, [contenteditable="true"]')) return true
  const button = element.closest('button')
  if (!button) return false
  if (key === 'Enter' || key === ' ') return true
  return !button.classList.contains('choice-button')
}

export function QuizSessionPage() {
  const { quizId: quizIdParam } = useParams({ from: '/quiz/$quizId' })
  const quizId = Number(quizIdParam)
  const navigate = useNavigate({ from: '/quiz/$quizId' })
  const sessionQuery = useQuery({
    queryKey: ['quiz-session', quizId],
    queryFn: () => getQuizSession(quizId),
    enabled: Number.isSafeInteger(quizId) && quizId > 0,
  })
  const [now, setNow] = useState(() => Date.now())
  const [confirmingUnansweredSubmit, setConfirmingUnansweredSubmit] = useState(false)

  useEffect(() => {
    document.body.classList.add('quiz-focus-mode')
    return () => document.body.classList.remove('quiz-focus-mode')
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const session = sessionQuery.data
  const locallyExpired = Boolean(session?.expiresAt && formatRemaining(session.expiresAt, now) === '00:00')
  const expired = Boolean(session?.expired || locallyExpired)
  const {
    position,
    drafts,
    draft,
    question,
    saveStates,
    failedQuestionIds,
    savingCount,
    localDraftUnavailable,
    positionSaveError,
    updateDraft,
    flushAllDirtyAnswers,
    retryQuestionSave,
    clearLocalDrafts,
    moveTo,
  } = useQuizSessionPersistence({ quizId, session, expired })

  const submitMutation = useSessionMutation({
    mutationFn: async () => {
      const generation = getSessionGeneration()
      await flushAllDirtyAnswers()
      requireCurrentSession(generation)
      return submitQuiz(quizId)
    },
    onSuccess: () => {
      clearLocalDrafts()
      void navigate({ to: '/quiz/$quizId/result', params: { quizId: String(quizId) } })
    },
    onError: async (_error, _variables, generation) => {
      try {
        await getQuizResult(quizId)
        if (generation !== getSessionGeneration()) return
        clearLocalDrafts()
        void navigate({ to: '/quiz/$quizId/result', params: { quizId: String(quizId) } })
      } catch {
        // The quiz is still in progress, or its result could not be confirmed.
      }
    },
  })

  useEffect(() => {
    const signalKey = `quiz:${quizId}:submit`
    if (submitMutation.isPending) setAppUpdateSafetySignal(signalKey, { quizSubmitting: 1 })
    else clearAppUpdateSafetySignal(signalKey)
    return () => clearAppUpdateSafetySignal(signalKey)
  }, [quizId, submitMutation.isPending])

  useEffect(() => {
    setConfirmingUnansweredSubmit(false)
  }, [position])

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (submitMutation.isPending || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
      if (shouldIgnoreQuizShortcutTarget(event.target, event.key)) return
      if (event.key === 'ArrowRight' || event.key === 'Enter') {
        event.preventDefault()
        moveTo(position + 1)
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        moveTo(position - 1)
      }
      if (!canEditQuizAnswerByShortcut(session?.status, expired)) return
      if (event.key.toLowerCase() === 'r') {
        event.preventDefault()
        updateDraft({ reviewNeeded: !draft.reviewNeeded })
      }
      if (question?.questionType === 'MULTIPLE_CHOICE' && ['1', '2', '3', '4'].includes(event.key)) {
        const choice = question.choices[Number(event.key) - 1]
        if (choice) {
          event.preventDefault()
          updateDraft({ selectedChoiceKey: choice.choiceKey, answerText: null })
        }
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [draft.reviewNeeded, expired, moveTo, position, question, session?.status, submitMutation.isPending, updateDraft])

  const timerLabel = useMemo(() => formatRemaining(session?.expiresAt ?? null, now), [now, session?.expiresAt])
  if (!Number.isSafeInteger(quizId) || quizId <= 0) {
    return <ErrorState message="유효하지 않은 Quiz입니다." onRetry={() => window.history.back()} />
  }
  if (sessionQuery.isPending) return <PageSkeleton rows={5} />
  if (sessionQuery.isError || !session) {
    return <ErrorState message="Quiz 세션을 불러오지 못했습니다." onRetry={() => void sessionQuery.refetch()} />
  }
  if (!question) {
    return <ErrorState message="Quiz에 문항이 없습니다." onRetry={() => void sessionQuery.refetch()} />
  }

  const answeredCount = Object.values(drafts)
    .filter((answer) => answer.selectedChoiceKey || answer.answerText?.trim())
    .length
  const unansweredCount = Math.max(0, session.questions.length - answeredCount)
  const saveState = saveStates[question.questionId] ?? 'saved'
  const failedQuestionIndex = session.questions.findIndex((item) => failedQuestionIds.includes(item.questionId))

  const requestSubmit = () => {
    if (unansweredCount > 0 && !confirmingUnansweredSubmit) {
      setConfirmingUnansweredSubmit(true)
      return
    }
    setConfirmingUnansweredSubmit(false)
    submitMutation.mutate()
  }

  return (
    <section className="quiz-focus-page">
      <header className="quiz-focus-header">
        <div>
          <p className="eyebrow">문제 풀이 · {sourceLabel(session.source)}</p>
          <strong>{session.questions.length}문제</strong>
        </div>
        <div className="quiz-focus-header-actions">
          {timerLabel && (
            <strong className={expired ? 'timer expired' : 'timer'}>{expired ? '시간 종료' : timerLabel}</strong>
          )}
          <details className="quiz-shortcuts">
            <summary aria-label="키보드 단축키 보기">단축키</summary>
            <div className="quiz-shortcuts-popover" aria-label="키보드 단축키">
              {question.questionType === 'MULTIPLE_CHOICE' && <span><kbd>1–4</kbd><span>선택지 고르기</span></span>}
              <span><kbd>←</kbd><span>이전 문제</span></span>
              <span><kbd>→</kbd><kbd>Enter</kbd><span>다음 문제</span></span>
              <span><kbd>R</kbd><span>복습 필요 전환</span></span>
            </div>
          </details>
          <Link className="quiz-exit-link" to="/quiz" search={defaultQuizSearch} aria-label="문제 설정으로 나가기">나가기</Link>
        </div>
      </header>

      <div className="quiz-focus-progress-heading">
        <strong>현재 문제 {position + 1} / {session.questions.length}</strong>
        <span>답변 {answeredCount} / {session.questions.length}</span>
      </div>
      <div className="quiz-progress quiz-focus-progress" aria-label={`답변 진행률 ${answeredCount}/${session.questions.length}`}>
        <span style={{ width: `${(answeredCount / session.questions.length) * 100}%` }} />
      </div>

      <div className={`quiz-session-save-summary${failedQuestionIds.length > 0 ? ' error-text' : ''}`} role="status" aria-live="polite">
        {failedQuestionIds.length > 0
          ? `저장 실패 ${failedQuestionIds.length}개 문항`
          : savingCount > 0
            ? `${savingCount}개 문항 저장 중`
            : '모두 저장됨'}
        {failedQuestionIndex >= 0 && (
          <button className="text-button" type="button" onClick={() => moveTo(failedQuestionIndex)}>
            실패 문항으로 이동
          </button>
        )}
      </div>
      {localDraftUnavailable && (
        <p className="helper-text error-text" role="alert">
          브라우저 임시 저장을 사용할 수 없습니다. 서버 저장 상태를 확인한 뒤 이동하세요.
        </p>
      )}

      <article className="quiz-question-card quiz-focus-card">
        <div className="quiz-focus-question-heading">
          <strong>Q{position + 1}</strong>
          <div className="chip-row">
            <span className="chip">{questionTypeLabel(question.questionType)}</span>
            <span className="chip">{difficultyLabel(question.difficulty)}</span>
            {question.concepts.map((concept) => <span className="chip" key={concept.id}>{concept.title}</span>)}
          </div>
        </div>

        <MarkdownContent className="quiz-prompt quiz-focus-prompt">{question.promptMarkdown}</MarkdownContent>

        {question.questionType === 'MULTIPLE_CHOICE' ? (
          <div className="choice-list quiz-focus-choice-list">
            {question.choices.map((choice, index) => (
              <button
                key={choice.choiceKey}
                type="button"
                className={draft.selectedChoiceKey === choice.choiceKey ? 'choice-button selected' : 'choice-button'}
                aria-pressed={draft.selectedChoiceKey === choice.choiceKey}
                disabled={expired || session.status !== 'IN_PROGRESS' || submitMutation.isPending}
                onClick={() => updateDraft({ selectedChoiceKey: choice.choiceKey, answerText: null })}
              >
                <span>{choiceLabel(index)}</span>
                <MarkdownContent>{choice.contentMarkdown}</MarkdownContent>
              </button>
            ))}
          </div>
        ) : (
          <textarea
            className="quiz-answer-editor"
            aria-label="문제 답안"
            value={draft.answerText ?? ''}
            disabled={expired || session.status !== 'IN_PROGRESS' || submitMutation.isPending}
            placeholder="답안을 입력하면 자동 저장됩니다."
            onChange={(event) => updateDraft({ answerText: event.target.value, selectedChoiceKey: null })}
          />
        )}

        <label className="quiz-review-toggle quiz-focus-review-toggle">
          <input
            type="checkbox"
            checked={draft.reviewNeeded}
            disabled={expired || session.status !== 'IN_PROGRESS' || submitMutation.isPending}
            onChange={(event) => updateDraft({ reviewNeeded: event.target.checked })}
          />
          복습 필요
          <span>이 문항을 나중에 다시 확인합니다.</span>
        </label>

        <div className="quiz-question-actions quiz-focus-actions">
          <button className="secondary-button" type="button" disabled={position === 0 || submitMutation.isPending} onClick={() => moveTo(position - 1)}>
            ← 이전
          </button>
          {saveState === 'error' ? (
            <button className="text-button error-text" type="button" onClick={() => retryQuestionSave(question.questionId)}>
              저장 실패 · 다시 저장
            </button>
          ) : unansweredCount > 0 && (
            <button className="text-button" type="button" onClick={() => {
              const next = session.questions.findIndex((item) => {
                const answer = drafts[item.questionId] ?? emptyQuizDraft
                return !answer.selectedChoiceKey && !answer.answerText?.trim()
              })
              if (next >= 0) moveTo(next)
            }}>첫 미답변으로</button>
          )}
          {position < session.questions.length - 1 ? (
            <button className="primary-button" type="button" disabled={submitMutation.isPending} onClick={() => moveTo(position + 1)}>다음 →</button>
          ) : (
            <button
              className="primary-button"
              type="button"
              disabled={submitMutation.isPending}
              onClick={requestSubmit}
            >
              {submitMutation.isPending ? '저장 및 제출 중…' : '제출하기'}
            </button>
          )}
        </div>

        {confirmingUnansweredSubmit && unansweredCount > 0 && (
          <div className="state-card" role="alert">
            <span>미답변 문항이 {unansweredCount}개 남아 있습니다. 그대로 제출할까요?</span>
            <div className="chip-row">
              <button className="primary-button" type="button" disabled={submitMutation.isPending} onClick={() => { setConfirmingUnansweredSubmit(false); submitMutation.mutate() }}>
                미답변 포함 제출
              </button>
              <button className="secondary-button" type="button" onClick={() => setConfirmingUnansweredSubmit(false)}>
                계속 풀기
              </button>
            </div>
          </div>
        )}

        {positionSaveError && (
          <p className="helper-text error-text">재개 위치를 저장하지 못했습니다. 다음 이동 때 다시 시도합니다.</p>
        )}
        {expired && (
          <p className="helper-text error-text">시간이 종료되었습니다. 답안 변경은 막혔지만 제출은 할 수 있습니다.</p>
        )}
        {submitMutation.isError && (
          <p className="helper-text error-text" role="alert">
            {failedQuestionIds.length > 0
              ? `저장하지 못한 답안이 ${failedQuestionIds.length}개 있습니다. 실패한 문항을 다시 저장한 뒤 제출하세요.`
              : '제출 결과를 확인하지 못했습니다. 다시 시도하면 서버의 제출 상태를 먼저 확인합니다.'}
          </p>
        )}
      </article>

      <details className="quiz-question-jump">
        <summary>문항 목록 <span>{answeredCount}/{session.questions.length} 답변</span></summary>
        <div className="quiz-question-jump-grid">
          {session.questions.map((item, index) => {
            const itemDraft = drafts[item.questionId] ?? emptyQuizDraft
            const navigationState = classifyQuizNavigation({
              isCurrent: index === position,
              selectedChoiceKey: itemDraft.selectedChoiceKey,
              answerText: itemDraft.answerText,
              reviewNeeded: itemDraft.reviewNeeded,
            })
            const stateClass = itemDraft.reviewNeeded ? 'review-needed' : navigationState.toLowerCase()
            const stateLabel = itemDraft.reviewNeeded && index === position
              ? '현재 · 복습 필요'
              : quizNavigationLabel(navigationState)
            return (
              <button
                key={item.questionId}
                className={`quiz-jump-button ${index === position ? 'current ' : ''}nav-${saveStates[item.questionId] === 'error' ? 'save-error' : stateClass}`}
                type="button"
                disabled={submitMutation.isPending}
                aria-label={`문항 ${index + 1}, ${saveStates[item.questionId] === 'error' ? '저장 실패' : stateLabel}`}
                aria-current={index === position ? 'step' : undefined}
                onClick={() => moveTo(index)}
              >
                <strong>{index + 1}</strong>
                <small>{saveStates[item.questionId] === 'error' ? '저장 실패' : itemDraft.reviewNeeded ? '복습' : stateLabel}</small>
              </button>
            )
          })}
        </div>
        <div className="quiz-question-nav-legend" aria-label="문제 상태">
          <span><i className="nav-key current" />현재</span>
          <span><i className="nav-key answered" />답변 완료</span>
          <span><i className="nav-key unanswered" />미답변</span>
          <span><i className="nav-key review-needed" />복습 필요</span>
        </div>
      </details>
    </section>
  )
}
