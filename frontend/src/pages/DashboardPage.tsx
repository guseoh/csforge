import { useState } from 'react'
import { quizScoreDescription } from '../lib/quiz-score'
import { ProgressLine } from '../components/ProgressLine'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { EmptyState, ErrorState, PageSkeleton } from '../components/AsyncStates'
import { LearningInsightsSection } from '../components/LearningInsightsSection'
import { getDashboard, type Dashboard, type DashboardHeatmapDay } from '../lib/dashboard-api'
import { getConcepts } from '../lib/learning-api'
import { selectRecentConcepts } from '../lib/learning-recent'
import { defaultLearningSearch } from '../lib/learning-search'
import { defaultQuizSearch } from '../lib/quiz-search'
import { defaultWrongNoteSearch } from '../lib/wrong-note-search'

function percent(value: number | null) {
  return value === null ? '—' : `${Math.round(value)}%`
}

function heatmapLevel(day: DashboardHeatmapDay) {
  if (day.activityCount === 0) return 'heatmap-cell level-0'
  if (day.activityCount === 1) return 'heatmap-cell level-1'
  if (day.activityCount <= 3) return 'heatmap-cell level-2'
  return 'heatmap-cell level-3'
}

function formatDate(value: string | null) {
  if (!value) return '—'
  return new Date(value).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' })
}

const quizSources = {
  STANDARD: '일반 문제',
  REVIEW: '복습 퀴즈',
  WRONG_RETRY: '오답 다시 풀기',
}

function quizStatus(status: string) {
  if (status === 'COMPLETED') return '완료'
  if (status === 'SUBMITTED') return '제출됨'
  return status
}

function quizSourceLabel(source: string) {
  return ({ STANDARD: '일반 문제', WRONG_RETRY: '오답 다시 풀기', REVIEW: '복습' } as Record<string, string>)[source] ?? source
}

/** 롤링 365일 히트맵의 실제 날짜를 기준으로 2개월 간격의 월 레이블을 계산한다. */
export function deriveHeatmapMonths(heatmap: DashboardHeatmapDay[]): string[] {
  if (heatmap.length === 0) return []
  const months: string[] = []
  let lastMonth = ''
  for (const day of heatmap) {
    const monthPart = day.date.slice(5, 7)
    if (monthPart && monthPart !== lastMonth) {
      lastMonth = monthPart
      months.push(`${Number(monthPart)}월`)
    }
  }
  if (months.length <= 6) return months
  return months.filter((_, index) => index % 2 === 0).slice(0, 6)
}

function recentQuizPerformanceLabel(quiz: Dashboard['recentQuizzes'][number]) {
  return quizScoreDescription({
    correct: quiz.correctCount,
    wrong: quiz.wrongCount,
    unanswered: quiz.unansweredCount,
    selfCheckPending: quiz.pendingSelfCheckCount,
  })
}

export function DashboardPage() {
  const [deferredQuizId, setDeferredQuizId] = useState<number | null>(null)
  const dashboardQuery = useQuery({ queryKey: ['dashboard'], queryFn: getDashboard })
  const recentConceptsQuery = useQuery({
    queryKey: ['concepts', { page: 0, size: 4, sort: 'VIEWED' }],
    queryFn: () => getConcepts({ page: 0, size: 4, sort: 'VIEWED' }),
  })

  if (dashboardQuery.isPending) return <PageSkeleton rows={5} />
  if (dashboardQuery.isError || !dashboardQuery.data) {
    return <ErrorState message="홈을 불러오지 못했습니다." onRetry={() => void dashboardQuery.refetch()} />
  }

  const dashboard = dashboardQuery.data
  const recentConcepts = recentConceptsQuery.data ? selectRecentConcepts(recentConceptsQuery.data.items).slice(0, 3) : []
  const recentConcept = recentConcepts[0] ?? null
  const progressedAreas = dashboard.areaProgress.filter((area) => area.startedConceptCount > 0)
  const untouchedAreas = dashboard.areaProgress.filter((area) => area.startedConceptCount === 0)
  const showingProgressedAreas = progressedAreas.length > 0
  const areaPool = showingProgressedAreas ? progressedAreas : untouchedAreas
  const recentAreaInPool = recentConcept ? areaPool.find((area) => area.areaSlug === recentConcept.areaSlug) : undefined
  const featuredAreas = [
    ...(recentAreaInPool ? [recentAreaInPool] : []),
    ...areaPool.filter((area) => area.areaSlug !== recentAreaInPool?.areaSlug),
  ].slice(0, 4)
  const fallbackArea = featuredAreas.find((area) => area.publishedConceptCount > 0)
    ?? dashboard.areaProgress.find((area) => area.publishedConceptCount > 0)
    ?? null
  const activeQuiz = dashboard.activeQuiz?.quizId === deferredQuizId ? null : dashboard.activeQuiz
  const primaryKind = activeQuiz
    ? 'quiz'
    : dashboard.today.reviewDueCount > 0
      ? 'review'
      : recentConcept
        ? 'concept'
        : fallbackArea
          ? 'area'
          : 'learning'
  const continuationLabel = activeQuiz
    ? '진행 중인 퀴즈'
    : dashboard.today.reviewDueCount > 0
      ? '복습'
      : recentConcept
        ? '최근 본 개념'
        : fallbackArea
          ? '학습 시작'
          : '커리큘럼'
  const continuationTitle = activeQuiz
    ? '풀던 퀴즈 이어가기'
    : dashboard.today.reviewDueCount > 0
      ? `지금 풀 수 있는 ${dashboard.today.reviewDueCount}문항`
      : recentConcept
        ? recentConcept.title
        : fallbackArea
          ? fallbackArea.areaName
          : '학습 영역에서 시작하기'
  const continuationDescription = activeQuiz
    ? `${activeQuiz.questionCount}문항 중 ${activeQuiz.answeredCount}문항까지 답했습니다. 마지막 저장 위치에서 바로 이어집니다.`
    : dashboard.today.reviewDueCount > 0
      ? '복습할 문항 수를 고르고 시작하세요.'
      : recentConcept
        ? recentConcept.summary ?? `${recentConcept.areaName} · ${recentConcept.topicTitle}에서 읽던 개념입니다.`
        : fallbackArea
          ? '진행 중인 학습이 없습니다. 이 영역의 커리큘럼에서 첫 개념을 골라 시작할 수 있습니다.'
          : '학습 콘텐츠를 준비한 뒤 학습 영역에서 첫 개념을 선택하세요.'
  const continuationMeta = activeQuiz
    ? `시작 ${formatDate(activeQuiz.startedAt)} · 남은 ${Math.max(0, activeQuiz.questionCount - activeQuiz.answeredCount)}문항`
    : dashboard.today.reviewDueCount > 0
      ? '오답 노트와 복습 일정 기준'
      : recentConcept
        ? `${recentConcept.areaName} · ${recentConcept.topicTitle} · 레벨 ${recentConcept.level}`
        : fallbackArea
          ? `${fallbackArea.publishedConceptCount}개 개념${fallbackArea.completedConceptCount > 0 ? ` · ${fallbackArea.completedConceptCount}개 완료` : ''}`
          : '학습 콘텐츠 상태를 확인하세요.'
  const showReviewFollowUp = activeQuiz !== null && dashboard.today.reviewDueCount > 0
  const showConceptFollowUp = recentConcept !== null && primaryKind !== 'concept'
  const showNewLearningFollowUp = fallbackArea !== null && primaryKind !== 'area'
    && !(showReviewFollowUp && showConceptFollowUp)
  const areaSectionTitle = showingProgressedAreas ? '진행 중인 학습 영역' : '다음 학습 영역'
  const areaSectionDescription = showingProgressedAreas
    ? '이미 시작한 영역에서 다음 개념을 이어가세요.'
    : '관심 있는 영역을 골라 커리큘럼을 시작하세요.'

  return (
    <section className="page-section dashboard-page home-page">
      <header className="home-heading">
        <h1>오늘의 학습</h1>
        <p className="dashboard-date">{formatDate(dashboard.asOf)} 기준</p>
      </header>

      <section className={`home-continuation home-continuation-${primaryKind}`} aria-labelledby="home-continuation-title">
        <div className="home-continuation-copy">
          <p className="eyebrow">{continuationLabel}</p>
          <h2 id="home-continuation-title">{continuationTitle}</h2>
          <p>{continuationDescription}</p>
          <span className="home-continuation-meta">{continuationMeta}</span>
        </div>
        <div className="home-continuation-action">
          {activeQuiz ? (
            <>
              <Link className="primary-button" to="/quiz/$quizId" params={{ quizId: String(activeQuiz.quizId) }}>이어 풀기 · {activeQuiz.questionCount - activeQuiz.answeredCount}문항 남음</Link>
              <button className="text-button" type="button" onClick={() => setDeferredQuizId(activeQuiz.quizId)}>나중에</button>
            </>
          ) : dashboard.today.reviewDueCount > 0 ? (
            <Link className="primary-button" to="/review" search={{ page: 0, due: 'ALL' }}>복습 일정 보기</Link>
          ) : recentConcept ? (
            <Link className="primary-button" to="/concepts/$conceptId" params={{ conceptId: String(recentConcept.id) }}>계속 읽기</Link>
          ) : fallbackArea ? (
            <Link className="primary-button" to="/learning/$areaSlug" params={{ areaSlug: fallbackArea.areaSlug }} search={defaultLearningSearch}>학습 시작</Link>
          ) : (
            <Link className="primary-button" to="/learning" search={defaultLearningSearch}>학습 영역 보기</Link>
          )}
        </div>
        {showReviewFollowUp && <Link className="secondary-button" to="/review" search={{ page: 0, due: 'ALL' }}>복습 · 지금 풀 수 있는 {dashboard.today.reviewDueCount}문항</Link>}
      </section>

      {!activeQuiz && dashboard.activeQuiz && <Link className="text-button" to="/quiz/$quizId" params={{ quizId: String(dashboard.activeQuiz.quizId) }}>진행 중인 퀴즈 이어 풀기 →</Link>}
      {recentConceptsQuery.isError && (
        <div className="home-inline-state error-text" role="alert">
          최근 본 개념을 불러오지 못했습니다.
          <button className="text-button" type="button" onClick={() => void recentConceptsQuery.refetch()}>다시 시도</button>
        </div>
      )}

      {(showConceptFollowUp || showNewLearningFollowUp) && (
        <section className="home-follow-up" aria-labelledby="home-follow-up-heading">
          <div className="dashboard-section-heading home-follow-up-heading">
            <h2 id="home-follow-up-heading">이어갈 학습</h2>
          </div>
          <div className="home-follow-up-list">
            {showConceptFollowUp && recentConcept && (
              <Link className="home-follow-up-row" to="/concepts/$conceptId" params={{ conceptId: String(recentConcept.id) }}>
                <span className="home-follow-up-copy"><span>최근 본 개념</span><strong>{recentConcept.title}</strong><small>{recentConcept.areaName} · {recentConcept.topicTitle}</small></span>
                <span className="home-row-action">계속 읽기 →</span>
              </Link>
            )}
            {showNewLearningFollowUp && fallbackArea && (
              <Link className="home-follow-up-row" to="/learning/$areaSlug" params={{ areaSlug: fallbackArea.areaSlug }} search={defaultLearningSearch}>
                <span className="home-follow-up-copy"><span>새로운 학습</span><strong>{fallbackArea.areaName}</strong><small>커리큘럼에서 다음 미학습 개념을 찾아보세요.</small></span>
                <span className="home-row-action">개념 찾기 →</span>
              </Link>
            )}
          </div>
        </section>
      )}

      {dashboard.areaProgress.length === 0 && <Link className="secondary-button" to="/settings/import">학습 콘텐츠 준비</Link>}

      {dashboard.areaProgress.length > 0 && (
        <section className="dashboard-section dashboard-area-section">
          <div className="dashboard-section-heading">
            <h2>{areaSectionTitle}</h2>
            <Link className="text-link" to="/learning" search={defaultLearningSearch}>전체 {dashboard.areaProgress.length}개 영역 보기 →</Link>
          </div>
          <p className="dashboard-section-copy">{areaSectionDescription}</p>
          <div className="dashboard-area-list home-area-grid">
            {featuredAreas.map((area, index) => {
              const started = area.startedConceptCount > 0 || area.completedConceptCount > 0
              const hasPublished = area.publishedConceptCount > 0
              return (
                <Link className="home-area-card" key={area.areaSlug} to="/learning/$areaSlug" params={{ areaSlug: area.areaSlug }} search={defaultLearningSearch}>
                  <span className="home-area-card-heading">
                    <span className="dashboard-area-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                    <strong>{area.areaName}</strong>
                    <span className="home-area-arrow" aria-hidden="true">→</span>
                  </span>
                  {started && hasPublished ? (
                    <>
                      <span className="home-area-progress">
                        <span>완료 {area.completedConceptCount} · 읽는 중 {Math.max(0, area.startedConceptCount - area.completedConceptCount)} · 전체 {area.publishedConceptCount}개 개념</span>
                        <b>{percent(area.completionPercent)}</b>
                      </span>
                      <ProgressLine total={area.publishedConceptCount} started={area.startedConceptCount} completed={area.completedConceptCount} label={`${area.areaName} 진행`} />
                      <span className="home-area-levels">
                        {area.levels.map((level) => <span key={level.level}>L{level.level} {level.completed}/{level.total}</span>)}
                      </span>
                    </>
                  ) : <span>{hasPublished ? `${area.publishedConceptCount}개 개념 · 미시작` : '공개된 개념 없음'}</span>}
                </Link>
              )
            })}
          </div>
        </section>
      )}

      <div className="dashboard-lower-grid home-history-grid">
        <section className="dashboard-section">
          <div className="dashboard-section-heading"><div><p className="eyebrow">학습 이력</p><h2>최근 문제 풀이</h2></div><Link className="text-link" to="/quiz" search={defaultQuizSearch}>새 문제 →</Link></div>
          {dashboard.recentQuizzes.length === 0 ? <EmptyState message="제출된 문제가 아직 없습니다." /> : <div className="dashboard-list">{dashboard.recentQuizzes.map((quiz) => <Link className="dashboard-list-item" key={quiz.quizId} to="/quiz/$quizId/result" params={{ quizId: String(quiz.quizId) }}><div><strong>{quiz.scopeLabel ?? quizSourceLabel(quiz.source)}</strong><span>{quiz.scopeLabel ? `${quizSourceLabel(quiz.source)} · ` : ''}{quizStatus(quiz.status)} · {formatDate(quiz.startedAt)}</span></div><div className="dashboard-list-metric"><strong>{percent(quiz.accuracyPercent)}</strong><span>{recentQuizPerformanceLabel(quiz)}</span></div></Link>)}</div>}
        </section>

        <section className="dashboard-section">
          <div className="dashboard-section-heading"><div><p className="eyebrow">다시 보기</p><h2>약점 주제</h2></div><Link className="text-link" to="/wrong-notes" search={defaultWrongNoteSearch}>오답 노트 →</Link></div>
          {dashboard.weakTopics.length === 0 ? <p className="home-empty-line">최근 30일에 3회 이상 시도한 주제 중 약점으로 볼 주제가 없습니다.</p> : <div className="dashboard-list">{dashboard.weakTopics.map((topic) => <Link className="dashboard-list-item" key={topic.topicId} to="/learning/$areaSlug" params={{ areaSlug: topic.areaSlug }} search={defaultLearningSearch}><div><strong>{topic.topicTitle}</strong><span>{topic.areaName}</span></div><div className="dashboard-list-metric"><strong>{percent(topic.accuracyPercent)}</strong><span>{topic.attemptCount}회 시도 · 오답 {topic.wrongCount}</span></div></Link>)}</div>}
        </section>
      </div>

      <LearningInsightsSection areas={dashboard.areaProgress} />

      <details className="home-stats-disclosure">
        <summary><span><span className="eyebrow">학습 통계</span><strong>오늘 기록과 장기 활동 보기</strong></span><span className="disclosure-chevron" aria-hidden="true" /></summary>
        <div className="home-stats-content">
          <section className="dashboard-status-strip" aria-label="오늘의 학습 통계">
            <div className="dashboard-status-item"><span>오늘 푼 문제</span><strong>{dashboard.today.solvedCount}</strong><small>정답 {dashboard.today.correctCount} · 오답 {dashboard.today.wrongCount}</small></div>
            <div className="dashboard-status-item"><span>오늘 정확도</span><strong>{dashboard.today.solvedCount === 0 ? '—' : percent(dashboard.today.accuracyPercent)}</strong><small>{dashboard.today.solvedCount === 0 ? '확정 채점 문항이 없어 정확도를 계산하지 않습니다.' : '채점이 확정된 문항 기준 · 자기채점 대기 제외'}</small></div>
            <div className="dashboard-status-item"><span>복습 대기</span><strong>{dashboard.today.reviewDueCount}</strong><small>{dashboard.today.reviewDueCount > 0 ? '지금 시작할 수 있습니다.' : '현재 대기 중인 복습이 없습니다.'}</small></div>
            <div className="dashboard-status-item"><span>연속 학습</span><strong>{dashboard.currentStreak}일</strong><small>{dashboard.currentStreak === 0 ? '오늘 다시 시작해 보세요.' : '활동이 이어지고 있습니다.'}</small></div>
          </section>
          <div className="home-heatmap-heading"><strong>최근 365일 학습 활동</strong><span>개념 열람과 문제 풀이 기록</span></div>
          <div className="heatmap-shell">
            <div className="heatmap-months" aria-hidden="true">{deriveHeatmapMonths(dashboard.heatmap).map((label, index) => <span key={`${label}-${index}`}>{label}</span>)}</div>
            <div className="heatmap" aria-label="최근 365일 학습 활동">
              {dashboard.heatmap.map((day) => <span className={heatmapLevel(day)} key={day.date} title={`${day.date}: ${day.activityCount}회 활동`} aria-label={`${day.date}: ${day.activityCount}회 활동`} />)}
            </div>
            <div className="heatmap-legend"><span>적음</span><span className="heatmap-cell level-0" /><span className="heatmap-cell level-1" /><span className="heatmap-cell level-2" /><span className="heatmap-cell level-3" /><span>많음</span></div>
          </div>
        </div>
      </details>
    </section>
  )
}
