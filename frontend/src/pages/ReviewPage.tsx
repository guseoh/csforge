import { useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useMutation, useQuery } from '@tanstack/react-query'
import { EmptyState, ErrorState, PageSkeleton } from '../components/AsyncStates'
import { useToast } from '../components/toast/ToastProvider'
import { createReviewQuiz, getReviews, getReviewSummary } from '../lib/review-api'
import type { ReviewScheduleStatus } from '../lib/wrong-note-api'
import { compactMarkdownPreview } from '../lib/markdown'
import { classifyReviewTiming, hasActionableReviews, type ReviewTiming } from '../lib/review-timing'
import { useIdempotencyKey } from '../lib/use-idempotency-key'

const timingLabels: Record<ReviewTiming, string> = {
  OVERDUE: '기한 지남',
  DUE_NOW: '오늘 도래',
  NEXT_24H: '24시간 내',
  NEXT_7D: '7일 내',
  SCHEDULED: '복습 예정',
  MASTERED: '정리 완료',
}

const timingClasses: Record<ReviewTiming, string> = {
  OVERDUE: 'overdue',
  DUE_NOW: 'due',
  NEXT_24H: 'next24',
  NEXT_7D: 'next7',
  SCHEDULED: 'scheduled',
  MASTERED: 'mastered',
}

const reviewWindowChoices = [
  { value: 'ALL', label: '전체' },
  { value: 'OVERDUE', label: '기한 지남' },
  { value: 'DUE', label: '오늘 도래' },
  { value: 'NEXT_24H', label: '24시간 내' },
  { value: 'NEXT_7D', label: '7일 내' },
  { value: 'MASTERED', label: '완료' },
] as const

function reviewTiming(dueAt: string | null, status: ReviewScheduleStatus) {
  const timing = classifyReviewTiming(dueAt, status)
  return { label: timingLabels[timing], className: timingClasses[timing] }
}

export function ReviewPage() {
  const { showToast } = useToast()
  const search = useSearch({ from: '/review' })
  const navigate = useNavigate({ from: '/review' })
  const [requestedCount, setRequestedCount] = useState(5)
  const reviewCreationRequest = useIdempotencyKey()
  const summary = useQuery({ queryKey: ['review-summary'], queryFn: getReviewSummary })
  const reviews = useQuery({ queryKey: ['reviews', search], queryFn: () => getReviews({
    due: search.due === 'MASTERED' ? 'ALL' : search.due,
    status: search.due === 'MASTERED' ? 'MASTERED' : undefined,
    page: search.page,
    size: 20,
  }) })
  const create = useMutation({
    mutationFn: (count: number) => createReviewQuiz(count, reviewCreationRequest.requestIdFor({ operation: 'review-quiz', count })),
    onSuccess: (quiz) => {
      reviewCreationRequest.clear()
      void navigate({ to: '/quiz/$quizId', params: { quizId: String(quiz.quizId) } })
    },
    onError: () => showToast('error', '복습 문제를 만들지 못했습니다. 다시 시도하면 같은 생성 요청을 확인합니다.'),
  })

  if (summary.isPending || reviews.isPending) return <PageSkeleton rows={5} />
  if (summary.isError || reviews.isError) return <ErrorState message="복습 일정을 불러오지 못했습니다." onRetry={() => { void summary.refetch(); void reviews.refetch() }} />

  const updateDue = (due: string) => void navigate({ search: (current) => ({ ...current, due, page: 0 }) })
  const totalSchedules = summary.data.overdue + summary.data.dueNow + summary.data.next24Hours + summary.data.next7Days + summary.data.mastered
  const actionableCount = summary.data.overdue + summary.data.dueNow
  const sessionCount = Math.min(requestedCount, actionableCount)
  const hasSchedules = totalSchedules > 0
  const reviewCounts: Record<(typeof reviewWindowChoices)[number]['value'], number> = {
    ALL: totalSchedules,
    OVERDUE: summary.data.overdue,
    DUE: summary.data.dueNow,
    NEXT_24H: summary.data.next24Hours,
    NEXT_7D: summary.data.next7Days,
    MASTERED: summary.data.mastered,
  }

  return (
    <section className="page-section review-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">간격 반복</p>
          <h1>복습</h1>
          <p className="lead">다시 풀 시점이 된 문제부터 확인하고 기억을 이어가세요.</p>
        </div>
        {hasSchedules && (
          <div className="review-primary-action">
            {hasActionableReviews(summary.data) ? (
              <>
                <div className="review-primary-copy">
                  <strong>지금 풀 수 있는 {actionableCount}문항</strong>
                  <span>기한 지남 {summary.data.overdue}개 · 오늘 도래 {summary.data.dueNow}개</span>
                </div>
                <label className="review-session-count">문항 수 <select value={sessionCount} disabled={create.isPending} onChange={(event) => setRequestedCount(Number(event.target.value))}>
                  {[...new Set([5, 10, 20].map((count) => Math.min(count, actionableCount)))].map((count) => <option key={count} value={count}>{count}문항</option>)}
                </select></label>
                <button className="primary-button" disabled={create.isPending} onClick={() => create.mutate(sessionCount)}>
                  {create.isPending ? '문제 준비 중…' : `${sessionCount}문항 복습 시작`}
                </button>
              </>
            ) : <span className="helper-text">지금 시작할 복습은 0개입니다. 예정 문항은 해당 날짜가 되면 복습할 수 있습니다.</span>}
          </div>
        )}
      </div>

      {!hasSchedules ? (
        <EmptyState message="아직 복습할 내용이 없습니다." description="문제를 풀고 오답이나 복습 필요 항목이 생기면 이곳에 일정이 쌓입니다.">
          <Link className="primary-button" to="/quiz" search={{ areas: '', concepts: '', levels: '', difficulties: '', questionTypes: '', state: 'ALL', count: 10, timeLimitSeconds: null }}>문제 풀러 가기</Link>
        </EmptyState>
      ) : (
        <>
          <div className="review-window-toolbar" aria-label="복습 시점과 건수">
            <div className="review-window-tabs" role="group" aria-label="복습 시점">
              {reviewWindowChoices.map((choice) => (
                <button
                  className={`review-window-tab${search.due === choice.value ? ' selected' : ''}`}
                  key={choice.value}
                  type="button"
                  aria-pressed={search.due === choice.value}
                  onClick={() => updateDue(choice.value)}
                >
                  <span>{choice.label}</span>
                  <strong>{reviewCounts[choice.value]}</strong>
                </button>
              ))}
            </div>
          </div>
          <p className="review-count-guidance">기한이 지났거나 오늘 도래한 문제를 지금 복습할 수 있습니다. 이후 예정 문항은 기한에 맞춰 복습하세요.</p>

          {reviews.data.items.length === 0 ? (
            <EmptyState message="선택한 시점에 복습할 항목이 없습니다." description="다른 복습 시점을 선택하거나 전체 일정으로 돌아가세요.">
              {search.due !== 'ALL' && <button className="secondary-button" type="button" onClick={() => updateDue('ALL')}>전체 일정 보기</button>}
            </EmptyState>
          ) : (
            <div className="review-list">
              {reviews.data.items.map((item) => {
                const timing = reviewTiming(item.dueAt, item.status)
                return (
                  <article className="review-list-item" key={item.questionId}>
                    <div className="review-list-copy">
                      <h3>{compactMarkdownPreview(item.promptMarkdown)}</h3>
                      <p className="review-concept-path">{item.concepts.map((concept) => `${concept.areaName} · ${concept.title} · 레벨 ${concept.level}`).join(', ')}</p>
                      <div className="review-row-meta">
                        <span>복습 단계 {item.stage}</span>
                        <span>·</span>
                        <span>{item.status === 'SCHEDULED' ? '진행 중' : '정리 완료'}</span>
                      </div>
                    </div>
                    <div className="review-list-side">
                      <span className={`review-timing-label review-timing-${timing.className}`}>{timing.label}</span>
                      <strong className="review-due-date">{item.dueAt ? new Date(item.dueAt).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' }) : '정리 완료'}</strong>
                      {item.wrongNoteAvailable && <Link
                        className="review-row-action"
                        to="/wrong-notes/$questionId"
                        params={{ questionId: String(item.questionId) }}
                      >오답 기록 보기 →</Link>}
                      {item.concepts.length > 0 ? (
                        <Link
                          className="review-row-action"
                          to="/concepts/$conceptId"
                          params={{ conceptId: String(item.concepts[0].id) }}
                        >
                          관련 개념 읽기 →
                        </Link>
                      ) : <span className="review-row-action review-row-info">연결된 개념 없음 · 복습은 위에서 시작</span>}
                    </div>
                  </article>
                )
              })}
            </div>
          )}

          {reviews.data.page.totalPages > 1 && <div className="pagination">
            <button className="secondary-button" disabled={!reviews.data.page.hasPrevious} onClick={() => void navigate({ search: (current) => ({ ...current, page: Math.max(0, search.page - 1) }) })}>이전</button>
            <span>{search.page + 1} / {Math.max(1, reviews.data.page.totalPages)}</span>
            <button className="secondary-button" disabled={!reviews.data.page.hasNext} onClick={() => void navigate({ search: (current) => ({ ...current, page: search.page + 1 }) })}>다음</button>
          </div>}
        </>
      )}
    </section>
  )
}
