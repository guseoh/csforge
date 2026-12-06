import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSessionMutation } from '../lib/use-session-mutation'
import { ErrorState, PageSkeleton } from '../components/AsyncStates'
import { ChoiceRationale, OtherChoiceRationales } from '../components/ChoiceRationaleReview'
import { MarkdownContent } from '../components/MarkdownContent'
import { OverflowMenu } from '../components/OverflowMenu'
import { RubricChecklist } from '../components/RubricChecklist'
import { ApiRequestError } from '../lib/http'
import { getQuizResult, retryWrongQuiz, retryWrongQuizQuestion, selfCheckQuizQuestion, type QuizQuestionResult, type QuizResult } from '../lib/quiz-api'
import { defaultQuizSearch } from '../lib/quiz-search'
import { hasSubmittedAnswer, hasUnresolvedSelfCheck } from '../lib/quiz-result'
import { compactMarkdownPreview } from '../lib/markdown'
import { quizScoreDescription } from '../lib/quiz-score'
import { useIdempotencyKey } from '../lib/use-idempotency-key'

const questionTypes = { MULTIPLE_CHOICE: '객관식', SHORT_ANSWER: '단답형', DESCRIPTIVE: '서술형', SCENARIO: '시나리오' }
import { formatQuestionDifficulty } from '../lib/question-difficulty'

function sourceLabel(source: string) {
  return ({ STANDARD: '일반 문제', WRONG_RETRY: '오답 다시 풀기', REVIEW: '복습' } as Record<string, string>)[source] ?? source
}

function ResultAnswerPanel({
  label,
  heading,
  tone,
  children,
}: {
  label: string
  heading?: string | null
  tone?: 'user-wrong' | 'correct-answer'
  children: ReactNode
}) {
  return (
    <div className={['result-answer-panel', tone].filter(Boolean).join(' ')}>
      <span>{label}</span>
      {heading && <strong>{heading}</strong>}
      {children}
    </div>
  )
}

function MultipleChoiceAnswerReview({ question }: { question: QuizQuestionResult }) {
  const selectedChoice = question.choices.find((choice) => choice.choiceKey === question.selectedChoiceKey)
  const correctChoice = question.choices.find((choice) => choice.choiceKey === question.correctChoiceKey)
  const isCorrect = question.correct === true && question.selectedChoiceKey === question.correctChoiceKey

  if (isCorrect && selectedChoice) {
    return (
      <div className="result-answer-comparison single-panel">
        <ResultAnswerPanel
          label="내 답 · 정답"
          heading={`선택지 ${selectedChoice.choiceKey}`}
          tone="correct-answer"
        >
          <MarkdownContent>{selectedChoice.contentMarkdown}</MarkdownContent>
          <ChoiceRationale rationaleMarkdown={selectedChoice.rationaleMarkdown} label="이 선택지가 맞는 이유" />
        </ResultAnswerPanel>
        <OtherChoiceRationales
          choices={question.choices}
          excludedChoiceKeys={[selectedChoice.choiceKey]}
        />
      </div>
    )
  }

  return (
    <div className="result-answer-comparison">
      <ResultAnswerPanel
        label="내 답"
        heading={question.selectedChoiceKey ? `선택지 ${question.selectedChoiceKey}` : '제출하지 않음'}
        tone={question.correct === false ? 'user-wrong' : undefined}
      >
        {selectedChoice
          ? (
              <>
                <MarkdownContent>{selectedChoice.contentMarkdown}</MarkdownContent>
                <ChoiceRationale rationaleMarkdown={selectedChoice.rationaleMarkdown} label={question.correct === false ? '이 선택지가 틀린 이유' : '이 선택지가 맞는 이유'} />
              </>
            )
          : <p className="result-plain-answer">선택한 답이 없습니다.</p>}
      </ResultAnswerPanel>
      <ResultAnswerPanel
        label="정답"
        heading={question.correctChoiceKey ? `선택지 ${question.correctChoiceKey}` : '정답 선택지 없음'}
        tone="correct-answer"
      >
        {correctChoice
          ? (
              <>
                <MarkdownContent>{correctChoice.contentMarkdown}</MarkdownContent>
                {correctChoice.choiceKey !== question.selectedChoiceKey && (
                  <ChoiceRationale rationaleMarkdown={correctChoice.rationaleMarkdown} label="이 선택지가 맞는 이유" />
                )}
              </>
            )
          : <p className="result-plain-answer">등록된 정답 선택지가 없습니다.</p>}
      </ResultAnswerPanel>
      <OtherChoiceRationales
        choices={question.choices}
        excludedChoiceKeys={[question.selectedChoiceKey, question.correctChoiceKey].filter((key): key is string => key !== null)}
      />
    </div>
  )
}

function ShortAnswerExpected({ acceptedAnswers }: { acceptedAnswers: string[] }) {
  if (acceptedAnswers.length === 0) {
    return <p className="result-plain-answer">등록된 허용 답안이 없습니다.</p>
  }
  const [primary, ...aliases] = acceptedAnswers
  return (
    <>
      <p className="result-plain-answer"><strong>{primary}</strong></p>
      {aliases.length > 0 && (
        <details className="result-aliases-disclosure">
          <summary>허용 별칭 {aliases.length}개 더 보기</summary>
          <ul className="result-accepted-answers">
            {aliases.map((answer) => <li key={answer}>{answer}</li>)}
          </ul>
        </details>
      )}
    </>
  )
}

function TextAnswerReview({ question }: { question: QuizQuestionResult }) {
  const isSelfChecked = question.questionType === 'DESCRIPTIVE' || question.questionType === 'SCENARIO'
  const expectedLabel = isSelfChecked ? '모범 답안' : '허용 답안'

  if (question.correct === true && !isSelfChecked) {
    const aliases = question.acceptedAnswers.filter((a) => a.trim().toLowerCase() !== question.answerText?.trim().toLowerCase())
    return (
      <div className="result-answer-comparison single-panel">
        <ResultAnswerPanel label="내 답 · 정답" tone="correct-answer">
          <p className="result-plain-answer">{question.answerText?.trim() || question.acceptedAnswers[0] || ''}</p>
          {aliases.length > 0 && (
            <details className="result-aliases-disclosure">
              <summary>허용 별칭 {aliases.length}개 더 보기</summary>
              <ul className="result-accepted-answers">
                {aliases.map((answer) => <li key={answer}>{answer}</li>)}
              </ul>
            </details>
          )}
        </ResultAnswerPanel>
      </div>
    )
  }

  return (
    <div className="result-answer-comparison">
      <ResultAnswerPanel
        label="내 답"
        heading={question.answerText?.trim() ? null : '제출하지 않음'}
        tone={question.correct === false ? 'user-wrong' : undefined}
      >
        <p className="result-plain-answer">{question.answerText?.trim() || '작성한 답안이 없습니다.'}</p>
      </ResultAnswerPanel>
      <ResultAnswerPanel label={expectedLabel} tone="correct-answer">
        {question.modelAnswer
          ? <MarkdownContent>{question.modelAnswer}</MarkdownContent>
          : <ShortAnswerExpected acceptedAnswers={question.acceptedAnswers} />}
      </ResultAnswerPanel>
    </div>
  )
}

function SelfCheckCard({
  quizId,
  question,
  index,
  total,
  onPrev,
  onNext,
}: {
  quizId: number
  question: QuizQuestionResult
  index: number
  total: number
  onPrev: () => void
  onNext: () => void
}) {
  const queryClient = useQueryClient()
  const selfCheckMutation = useSessionMutation({
    mutationFn: (correct: boolean) => selfCheckQuizQuestion(quizId, question.questionId, correct),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['quiz-result', quizId] }),
  })
  const rubric = question.rubric ?? []

  return (
    <article className="quiz-result-question pending" data-self-check-target="true">
      <div className="quiz-result-question-body">
        <div className="self-check-stepper-head">
          <div className="quiz-result-question-summary-meta">
            <span className="quiz-result-question-number">Q{question.position + 1}</span>
            <span className="result-status result-status-pending">자기채점 대기</span>
            <span>{questionTypes[question.questionType]} · {formatQuestionDifficulty(question.difficulty)}</span>
            {question.concepts[0] && <span>{question.concepts[0].title}</span>}
          </div>
          {total > 1 && (
            <div className="self-check-stepper-nav" aria-label="자기채점 문항 이동">
              <span className="helper-text">{index + 1} / {total}</span>
              <button className="secondary-button" type="button" disabled={index === 0} onClick={onPrev}>이전</button>
              <button className="secondary-button" type="button" disabled={index >= total - 1} onClick={onNext}>다음</button>
            </div>
          )}
        </div>

        <MarkdownContent className="quiz-prompt">{question.promptMarkdown}</MarkdownContent>

        <TextAnswerReview question={question} />

        {rubric.length > 0 && <RubricChecklist key={question.questionId} rubric={rubric} interactive />}

        <div className="self-check-actions result-self-check-actions">
          <span className="helper-text">내 답과 모범 답안을 비교해 직접 판정하세요.</span>
          <button
            className="secondary-button self-check-correct"
            type="button"
            disabled={selfCheckMutation.isPending}
            onClick={() => selfCheckMutation.mutate(true)}
          >
            {selfCheckMutation.isPending ? '판정 저장 중…' : <><span aria-hidden="true">✓</span> 맞았어요</>}
          </button>
          <button
            className="secondary-button self-check-incorrect"
            type="button"
            disabled={selfCheckMutation.isPending}
            onClick={() => selfCheckMutation.mutate(false)}
          >
            {selfCheckMutation.isPending ? '판정 저장 중…' : <><span aria-hidden="true">✕</span> 틀렸어요</>}
          </button>
          {selfCheckMutation.isError && (
            <span className="helper-text error-text" role="alert">자기채점 결과를 저장하지 못했습니다. 다시 선택해 저장하세요.</span>
          )}
        </div>

        {question.explanationMarkdown && (
          <section className="result-explanation" aria-label="문제 해설">
            <p className="eyebrow">왜 이렇게 판단하나</p>
            <MarkdownContent>{question.explanationMarkdown}</MarkdownContent>
          </section>
        )}
      </div>
    </article>
  )
}

function QuestionResultCard({ quizId, question, source, defaultOpen = false, hasPendingSelfCheck = false }: {
  quizId: number
  question: QuizQuestionResult
  source: QuizResult['source']
  defaultOpen?: boolean
  hasPendingSelfCheck?: boolean
}) {
  const navigate = useNavigate({ from: '/quiz/$quizId/result' })
  const retryRequest = useIdempotencyKey()
  const retryQuestionMutation = useSessionMutation({
    mutationFn: () => retryWrongQuizQuestion(
      quizId,
      question.questionId,
      retryRequest.requestIdFor({ operation: 'retry-wrong-question', quizId, questionId: question.questionId }),
    ),
    onSuccess: (quiz) => {
      retryRequest.clear()
      void navigate({ to: '/quiz/$quizId', params: { quizId: String(quiz.quizId) } })
    },
  })
  const stateLabel = question.correct ? '정답' : '오답'
  const stateClass = question.correct === true ? 'correct' : 'wrong'
  const reviewScheduleLabel = !question.reviewScheduleStatus
    ? null
    : question.reviewScheduleStatus === 'MASTERED'
      ? '복습 일정 완료'
      : source === 'WRONG_RETRY' && question.correct === true
        ? '이번에는 정답입니다. 기존 복습 일정은 계속됩니다.'
        : '복습 일정에 등록됨'
  const rubric = question.rubric ?? []
  const primaryConcept = question.concepts[0]
  const hasMenuItems = question.wrongNoteAvailable || question.correct === false || question.concepts.length > 0

  return (
    <details className={`quiz-result-question ${stateClass}`} open={defaultOpen}>
      <summary className="quiz-result-question-summary">
        <span className="quiz-result-question-number">Q{question.position + 1}</span>
        <span className="quiz-result-question-summary-copy">
          <strong>{compactMarkdownPreview(question.promptMarkdown, 180)}</strong>
          <span className="quiz-result-question-summary-meta">
            <span className={`result-status result-status-${stateClass}`}>{stateLabel}</span>
            <span>{questionTypes[question.questionType]} · {formatQuestionDifficulty(question.difficulty)}</span>
            {primaryConcept && <span>{primaryConcept.title}</span>}
          </span>
        </span>
        <span className="disclosure-chevron" aria-hidden="true" />
      </summary>

      <div className="quiz-result-question-body">
        <MarkdownContent className="quiz-prompt">{question.promptMarkdown}</MarkdownContent>

        {question.questionType === 'MULTIPLE_CHOICE'
          ? <MultipleChoiceAnswerReview question={question} />
          : <TextAnswerReview question={question} />}

        {rubric.length > 0 && <RubricChecklist rubric={rubric} interactive={false} title="채점 기준" />}

        {question.explanationMarkdown && (
          <section className="result-explanation" aria-label="문제 해설">
            <p className="eyebrow">왜 이렇게 판단하나</p>
            <MarkdownContent>{question.explanationMarkdown}</MarkdownContent>
          </section>
        )}

        <footer className="result-question-footer-bar">
          <div className="result-question-footer-meta">
            {question.concepts.map((concept) => (
              <Link className="chip text-link" key={concept.id} to="/concepts/$conceptId" params={{ conceptId: String(concept.id) }}>
                {concept.title}
              </Link>
            ))}
            {reviewScheduleLabel && <span className="helper-text">{reviewScheduleLabel}</span>}
            {retryQuestionMutation.isError && (
              <span className="helper-text error-text" role="alert">새 Quiz를 시작하지 못했습니다. 다시 시도해 주세요.</span>
            )}
          </div>

          {hasMenuItems && (
            <OverflowMenu label={`Q${question.position + 1} 추가 작업`}>
              {question.wrongNoteAvailable && (
                <Link role="menuitem" to="/wrong-notes/$questionId" params={{ questionId: String(question.questionId) }}>
                  오답 노트 열기
                </Link>
              )}
              {question.correct === false && (
                <button
                  role="menuitem"
                  type="button"
                  disabled={hasPendingSelfCheck || retryQuestionMutation.isPending}
                  onClick={() => retryQuestionMutation.mutate()}
                >
                  {retryQuestionMutation.isPending ? '준비 중…' : '이 문제 다시 풀기'}
                </button>
              )}
              {question.correct === false && primaryConcept && (
                <Link
                  role="menuitem"
                  to="/quiz"
                  search={{ ...defaultQuizSearch, concepts: String(primaryConcept.id) }}
                >
                  이 개념 다른 문제 풀기
                </Link>
              )}
            </OverflowMenu>
          )}
        </footer>
      </div>
    </details>
  )
}

function QuizResultRecovery({ quizId, error }: { quizId: number; error: unknown }) {
  if (error instanceof ApiRequestError && error.status === 409) {
    return (
      <section className="page-section quiz-page result-recovery-page">
        <div className="state-card result-recovery-card">
          <p className="eyebrow">아직 풀이 중</p>
          <h1>문제 풀이를 먼저 마무리해 주세요.</h1>
          <p>제출이 끝난 뒤에 정답, 오답, 해설과 복습 항목을 확인할 수 있습니다.</p>
          <div className="result-recovery-actions">
            <Link className="primary-button" to="/quiz/$quizId" params={{ quizId: String(quizId) }}>계속 풀기</Link>
            <Link className="secondary-button" to="/quiz" search={defaultQuizSearch}>다른 문제 만들기</Link>
          </div>
        </div>
      </section>
    )
  }

  if (error instanceof ApiRequestError && error.status === 404) {
    return (
      <section className="page-section quiz-page result-recovery-page">
        <div className="state-card result-recovery-card">
          <p className="eyebrow">결과 없음</p>
          <h1>이 문제 풀이 기록을 찾을 수 없습니다.</h1>
          <p>삭제되었거나 존재하지 않는 Quiz일 수 있습니다. 새 문제를 시작해 주세요.</p>
          <div className="result-recovery-actions">
            <Link className="primary-button" to="/quiz" search={defaultQuizSearch}>새 문제 시작</Link>
          </div>
        </div>
      </section>
    )
  }

  return null
}

export function QuizResultPage() {
  const { quizId: quizIdParam } = useParams({ from: '/quiz/$quizId/result' })
  const quizId = Number(quizIdParam)
  const navigate = useNavigate({ from: '/quiz/$quizId/result' })
  const retryRequest = useIdempotencyKey()
  const [selfCheckIndex, setSelfCheckIndex] = useState(0)
  const resultQuery = useQuery({ queryKey: ['quiz-result', quizId], queryFn: () => getQuizResult(quizId), enabled: Number.isSafeInteger(quizId) && quizId > 0 })
  const retryMutation = useSessionMutation({
    mutationFn: () => retryWrongQuiz(
      quizId,
      retryRequest.requestIdFor({ operation: 'retry-wrong', quizId }),
    ),
    onSuccess: (quiz) => {
      retryRequest.clear()
      void navigate({ to: '/quiz/$quizId', params: { quizId: String(quiz.quizId) } })
    },
  })

  useEffect(() => {
    document.title = '문제 풀이 결과 · CSForge'
    return () => { document.title = 'CSForge' }
  }, [])

  if (!Number.isSafeInteger(quizId) || quizId <= 0) return <ErrorState message="유효하지 않은 문제 풀이입니다." onRetry={() => window.history.back()} />
  if (resultQuery.isPending) return <PageSkeleton rows={5} />
  if (resultQuery.isError || !resultQuery.data) {
    const recovery = <QuizResultRecovery quizId={quizId} error={resultQuery.error} />
    if (resultQuery.error instanceof ApiRequestError && (resultQuery.error.status === 409 || resultQuery.error.status === 404)) return recovery
    return <ErrorState message="문제 풀이 결과를 불러오지 못했습니다." onRetry={() => void resultQuery.refetch()} />
  }

  const result = resultQuery.data
  const hasPendingSelfCheck = hasUnresolvedSelfCheck(result.selfCheckPending)
  const allUnanswered = result.total > 0 && result.unanswered === result.total
  const accuracyLabel = result.accuracy === null ? '—' : `${Math.round(result.accuracy * 100)}%`
  const accuracyDescription = quizScoreDescription(result)
  const selfCheckQuestions = result.questions.filter((question) => question.gradingStatus === 'SELF_CHECK_REQUIRED')
  const finalizedQuestions = result.questions.filter((question) => question.gradingStatus !== 'SELF_CHECK_REQUIRED')
  const hasScheduledReview = finalizedQuestions.some((question) => question.reviewScheduleStatus === 'SCHEDULED')
  const hasMasteredReview = finalizedQuestions.some((question) => question.reviewScheduleStatus === 'MASTERED')
  const wrongQuestions = result.questions.filter((question) => question.gradingStatus !== 'SELF_CHECK_REQUIRED' && question.correct === false && hasSubmittedAnswer(question))
  const unansweredQuestions = result.questions.filter((question) => question.gradingStatus !== 'SELF_CHECK_REQUIRED' && !hasSubmittedAnswer(question))
  const correctQuestions = result.questions.filter((question) => question.correct === true)
  const clampedSelfCheckIndex = Math.min(selfCheckIndex, Math.max(0, selfCheckQuestions.length - 1))
  const activeSelfCheck = selfCheckQuestions[clampedSelfCheckIndex]
  const bulkRetryLabel = result.wrong > 0 && result.unanswered === 0
    ? '틀린 문제만 다시 풀기'
    : result.wrong > 0 && result.unanswered > 0
      ? '오답·미답변 다시 풀기'
      : '미답변 다시 풀기'
  const breakdownLine = result.breakdown.map((item) => `${item.topicTitle} ${item.correct}/${item.total}`).join(' · ')

  return (
    <section className="page-section quiz-page quiz-result-page-focused">
      <header className="quiz-result-heading">
        <div>
          <p className="eyebrow">풀이 결과 · {sourceLabel(result.source)}</p>
          <h1>문제 풀이 결과</h1>
        </div>
        <Link className="text-link" to="/quiz" search={defaultQuizSearch}>새 문제 →</Link>
      </header>

      <div className="quiz-result-summary-v2">
        <div className="quiz-result-summary-line">
          <div className="quiz-result-summary-main">
            {allUnanswered ? (
              <strong className="quiz-result-accuracy-value">{result.total}문항 모두 미답변</strong>
            ) : (
              <>
                <strong className="quiz-result-accuracy-value">{accuracyLabel}</strong>
                <p className="quiz-result-summary-desc">{accuracyDescription}</p>
              </>
            )}
          </div>
          <div className="quiz-result-stat-pills">
            <div><span>정답</span><strong>{result.correct}</strong></div>
            <div><span>오답</span><strong>{result.wrong}</strong></div>
            <div><span>미답변</span><strong>{result.unanswered}</strong></div>
            <div className={result.selfCheckPending > 0 ? 'pending-stat' : ''}><span>자기 채점</span><strong>{result.selfCheckPending}</strong></div>
          </div>
        </div>
        {allUnanswered && (
          <div className="result-next-actions">
            <button className="primary-button" type="button" disabled={retryMutation.isPending} onClick={() => retryMutation.mutate()}>
              {retryMutation.isPending ? '준비 중…' : `미답변 ${result.total}문항 다시 풀기`}
            </button>
            {retryMutation.isError && <span className="helper-text error-text" role="alert">문제를 시작하지 못했습니다. 다시 시도해 주세요.</span>}
          </div>
        )}
      </div>

      {result.breakdown.length > 0 && (
        <details className="result-breakdown-inline">
          <summary>
            <span className="result-breakdown-inline-summary">주제별: {breakdownLine}</span>
            <span className="disclosure-chevron" aria-hidden="true" />
          </summary>
          <div className="quiz-breakdown-list">
            {result.breakdown.map((item) => (
              <div className="quiz-breakdown" key={`${item.areaSlug}:${item.topicSlug}`}>
                <div><strong>{item.topicTitle}</strong><span>{item.areaName}</span></div>
                <span>{item.correct}/{item.total}개 정답</span>
              </div>
            ))}
          </div>
        </details>
      )}

      {(hasScheduledReview || hasMasteredReview) && (
        <p className="helper-text" role="status">
          {hasScheduledReview && '복습 일정에 등록된 문항이 있습니다.'}
          {hasScheduledReview && hasMasteredReview && ' '}
          {hasMasteredReview && '완료된 복습 일정도 있습니다.'}
          {' '}<Link className="text-link" to="/review" search={{ page: 0, due: 'ALL' }}>복습 일정 보기 →</Link>
        </p>
      )}

      {activeSelfCheck && (
        <section className="detail-section result-attention-section result-self-check-section">
          <div className="section-heading">
            <div><p className="eyebrow">판정이 필요한 문제</p><h2>자기채점 대기</h2></div>
            <span className="result-count">{selfCheckQuestions.length}개</span>
          </div>
          <SelfCheckCard
            key={activeSelfCheck.questionId}
            quizId={quizId}
            question={activeSelfCheck}
            index={clampedSelfCheckIndex}
            total={selfCheckQuestions.length}
            onPrev={() => setSelfCheckIndex((i) => Math.max(0, i - 1))}
            onNext={() => setSelfCheckIndex((i) => Math.min(selfCheckQuestions.length - 1, i + 1))}
          />
        </section>
      )}

      {wrongQuestions.length > 0 && (
        <section className="detail-section result-attention-section result-wrong-section">
          <div className="section-heading">
            <div><p className="eyebrow">다시 확인할 문제</p><h2>틀린 문제</h2></div>
            <span className="result-count">{wrongQuestions.length}개</span>
          </div>
          <div className="quiz-result-list quiz-result-attention-list">
            {wrongQuestions.map((question, index) => (
              <QuestionResultCard
                key={question.questionId}
                quizId={quizId}
                question={question}
                source={result.source}
                defaultOpen={index === 0}
                hasPendingSelfCheck={hasPendingSelfCheck}
              />
            ))}
          </div>
        </section>
      )}

      {unansweredQuestions.length > 0 && (
        <section className="detail-section result-attention-section result-unanswered-section">
          <div className="section-heading">
            <div><p className="eyebrow">채점 제외</p><h2>풀지 않은 문제</h2></div>
            <div className="result-unanswered-meta">
              <span className="result-count">{unansweredQuestions.length}개</span>
              {!allUnanswered && (
                <button
                  className="secondary-button"
                  type="button"
                  disabled={hasPendingSelfCheck || retryMutation.isPending}
                  onClick={() => retryMutation.mutate()}
                >
                  {retryMutation.isPending ? '준비 중…' : `${unansweredQuestions.length}문항 이어서 풀기`}
                </button>
              )}
            </div>
          </div>
          <ul className="result-unanswered-list">
            {unansweredQuestions.map((question) => (
              <li className="result-unanswered-row" key={question.questionId}>
                <span className="quiz-result-question-number">Q{question.position + 1}</span>
                <span className="result-unanswered-title">{compactMarkdownPreview(question.promptMarkdown, 180)}</span>
                <span className="result-unanswered-meta">
                  <span className="result-status result-status-unanswered">미답변</span>
                  {question.concepts[0] && <span>{question.concepts[0].title}</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {wrongQuestions.length === 0 && unansweredQuestions.length === 0 && selfCheckQuestions.length === 0 && (
        <div className="result-clear-state">
          <strong>다시 확인할 오답이나 미답변이 없습니다.</strong>
          <span>정답 문항의 해설이 필요하면 아래에서 펼쳐볼 수 있습니다.</span>
        </div>
      )}

      <div className="quiz-result-actions quiz-result-actions-focused">
        <div className="result-next-actions">
          {!allUnanswered && result.wrong + result.unanswered > 0 && (
            <button
              className="primary-button"
              type="button"
              disabled={hasPendingSelfCheck || retryMutation.isPending}
              onClick={() => retryMutation.mutate()}
            >
              {retryMutation.isPending ? '준비 중…' : bulkRetryLabel}
            </button>
          )}
          <Link className="secondary-button" to="/wrong-notes" search={{ page: 0, area: '', topic: '', level: '', difficulty: '', status: '', review: 'ALL', analysis: 'ALL', sort: 'RECENT' }}>오답 노트</Link>
          <Link className="secondary-button" to="/review" search={{ page: 0, due: 'ALL' }}>복습 일정</Link>
        </div>
        {result.selfCheckPending > 0 && <span className="helper-text error-text">자기채점을 모두 완료하면 다시 풀 수 있습니다.</span>}
        {result.selfCheckPending === 0 && result.wrong + result.unanswered === 0 && <span className="helper-text">다시 풀 문제는 없습니다.</span>}
        {result.wrong + result.unanswered > 0 && (
          <span className="helper-text result-retry-history-note">새 Quiz를 만들어 다시 풀며, 기존 답안·점수·오답 기록은 그대로 보존됩니다.</span>
        )}
        {!allUnanswered && retryMutation.isError && <span className="helper-text error-text" role="alert">새 Quiz를 시작하지 못했습니다. 다시 시도해 주세요.</span>}
      </div>

      {correctQuestions.length > 0 && (
        <details className="correct-result-disclosure">
          <summary><span><span className="eyebrow">필요할 때만</span><strong>정답 문항 {correctQuestions.length}개 보기</strong></span><span>해설과 답안 확인 <span className="disclosure-chevron" aria-hidden="true" /></span></summary>
          <div className="quiz-result-list correct-result-list">
            {correctQuestions.map((question, index) => <QuestionResultCard key={question.questionId} quizId={quizId} question={question} source={result.source} defaultOpen={index === 0} hasPendingSelfCheck={hasPendingSelfCheck} />)}
          </div>
        </details>
      )}
    </section>
  )
}
