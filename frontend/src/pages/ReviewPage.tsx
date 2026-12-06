import { useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useSessionMutation } from '../lib/use-session-mutation'
import { EmptyState, ErrorState, PageSkeleton } from '../components/AsyncStates'
import { useToast } from '../components/toast/ToastProvider'
import { createReviewQuiz, getReviews, getReviewSummary, type ReviewListItem } from '../lib/review-api'
import type { ReviewScheduleStatus } from '../lib/wrong-note-api'
import { compactMarkdownPreview } from '../lib/markdown'
import { classifyReviewTiming, hasActionableReviews, type ReviewTiming } from '../lib/review-timing'
import { formatRelativeDue } from '../lib/wrong-note-display'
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

const DEFAULT_DAILY_SET_SIZE = 15

function reviewTiming(dueAt: string | null, status: ReviewScheduleStatus) {
  const timing = classifyReviewTiming(dueAt, status)
  return { label: timingLabels[timing], className: timingClasses[timing] }
}

function groupReviewsByArea(items: ReviewListItem[]) {
  const groups = new Map<string, { label: string; items: ReviewListItem[] }>()
  for (const item of items) {
    const primary = item.concepts[0]
    const key = primary ? primary.areaName : '기타'
    const existing = groups.get(key)
    if (existing) {
      existing.items.push(item)
    } else {
      groups.set(key, { label: key, items: [item] })
    }
  }
  return [...groups.values()]
}

export function ReviewPage() {
  const { showToast } = useToast()
  const search = useSearch({ from: '/review' })
  const navigate = useNavigate({ from: '/review' })
  const [requestedCount, setRequestedCount] = useState(DEFAULT_DAILY_SET_SIZE)
  const reviewCreationRequest = useIdempotencyKey()
  const summary = useQuery({ queryKey: ['review-summary'], queryFn: getReviewSummary })
  const reviews = useQuery({ queryKey: ['reviews', search], queryFn: () => getReviews({
    due: search.due === 'MASTERED' ? 'ALL' : search.due,
    status: search.due === 'MASTERED' ? 'MASTERED' : undefined,
    page: search.page,
    size: 20,
  }) })
  const create = useSessionMutation({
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
  const countOptions = [...new Set([10, DEFAULT_DAILY_SET_SIZE, 20].map((count) => Math.min(count, actionableCount)).filter((count) => count > 0))]
  const hasSchedules = totalSchedules > 0
  const reviewCounts: Record<(typeof reviewWindowChoices)[number]['value'], number> = {
    ALL: totalSchedules,
    OVERDUE: summary.data.overdue,
    DUE: summary.data.dueNow,
    NEXT_24H: summary.data.next24Hours,
    NEXT_7D: summary.data.next7Days,
    MASTERED: summary.data.mastered,
  }
  const groupedReviews = groupReviewsByArea(reviews.data.items)

  return (
    <section className="page-section review-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">간격 반복</p>
          <h1>복습</h1>
        </div>
        {hasSchedules && (
          <div className="review-primary-action">
            {hasActionableReviews(summary.data) ? (
              <>
                <div className="review-primary-copy">
                  <strong>오늘의 복습 세트</strong>
                  <span>오래된 기한부터 주제별로 분산 선정</span>
                </div>
                <label className="review-session-count">세트 크기 <select value={sessionCount} disabled={create.isPending} onChange={(event) => setRequestedCount(Number(event.target.value))}>
                  {countOptions.map((count) => <option key={count} value={count}>{count}문항</option>)}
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

          {reviews.data.items.length === 0 ? (
            <EmptyState message="선택한 시점에 복습할 항목이 없습니다." description="다른 복습 시점을 선택하거나 전체 일정으로 돌아가세요.">
              {search.due !== 'ALL' && <button className="secondary-button" type="button" onClick={() => updateDue('ALL')}>전체 일정 보기</button>}
            </EmptyState>
          ) : (
            <div className="review-grouped-list">
              {groupedReviews.map((group) => (
                <section className="review-area-group" key={group.label}>
                  <header className="review-area-group-head">
                    <h2>{group.label}</h2>
                    <span className="result-count">{group.items.length}개</span>
                  </header>
                  <div className="review-list">
                    {group.items.map((item) => {
                      const timing = reviewTiming(item.dueAt, item.status)
                      return (
                        <article className="review-list-item" key={item.questionId}>
                          <div className="review-list-copy">
                            <h3>{compactMarkdownPreview(item.promptMarkdown)}</h3>
                            <p className="review-concept-path">{item.concepts.map((concept) => `${concept.title} · 레벨 ${concept.level}`).join(', ')}</p>
                            <div className="review-row-meta">
                              <span>복습 단계 {item.stage}</span>
                              <span>·</span>
                              <span>{item.status === 'SCHEDULED' ? '진행 중' : '정리 완료'}</span>
                            </div>
                          </div>
                          <div className="review-list-side">
                            <span className={`review-timing-label review-timing-${timing.className}`}>{timing.label}</span>
                            <strong className="review-due-date">{item.dueAt && item.status === 'SCHEDULED' ? formatRelativeDue(item.dueAt) : '정리 완료'}</strong>
                            {item.wrongNoteAvailable ? (
                              <Link
                                className="review-row-action"
                                to="/wrong-notes/$questionId"
                                params={{ questionId: String(item.questionId) }}
                              >
                                오답 기록 열기 →
                              </Link>
                            ) : item.concepts[0] ? (
                              <Link
                                className="review-row-action"
                                to="/concepts/$conceptId"
                                params={{ conceptId: String(item.concepts[0].id) }}
                              >
                                관련 개념 읽기 →
                              </Link>
                            ) : null}
                          </div>
                        </article>
                      )
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}

          {reviews.data.page.totalPages > 1 && (
            <div className="pagination">
              <button className="secondary-button" type="button" disabled={!reviews.data.page.hasPrevious} onClick={() => void navigate({ search: (current) => ({ ...current, page: Math.max(0, current.page - 1) }) })}>이전</button>
              <span>{search.page + 1} / {reviews.data.page.totalPages}</span>
              <button className="secondary-button" type="button" disabled={!reviews.data.page.hasNext} onClick={() => void navigate({ search: (current) => ({ ...current, page: current.page + 1 }) })}>다음</button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
