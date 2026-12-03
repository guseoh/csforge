import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { EmptyState, ErrorState, PageSkeleton } from '../components/AsyncStates'
import { ProgressLine } from '../components/ProgressLine'
import { getLearningAreas, type AreaSummary } from '../lib/learning-api'
import { defaultLearningSearch } from '../lib/learning-search'
import { defaultBookmarksSearch } from '../lib/bookmarks-search'
import { defaultQuizSearch } from '../lib/quiz-search'

/** Fewer graded attempts than this make an area accuracy a guess, so it is shown with its sample size. */
const MIN_ACCURACY_SAMPLE = 10

function completionPercent(area: AreaSummary) {
  if (area.publishedConceptCount === 0) return 0
  return Math.round((area.completedConceptCount / area.publishedConceptCount) * 100)
}

function accuracyLabel(area: AreaSummary) {
  if (area.finalizedAttemptCount === 0) return null
  const accuracy = `정답률 ${Math.round(area.accuracyPercent)}%`
  return area.finalizedAttemptCount < MIN_ACCURACY_SAMPLE ? `${accuracy}(${area.finalizedAttemptCount}회 풀이)` : accuracy
}

function AreaRow({ area, index }: { area: AreaSummary; index: number }) {
  const completion = completionPercent(area)
  const started = area.startedConceptCount > 0 || area.completedConceptCount > 0
  const finished = area.publishedConceptCount > 0 && area.completedConceptCount >= area.publishedConceptCount
  const stateLabel = area.publishedConceptCount === 0 ? '콘텐츠 없음' : finished ? '완료' : started ? '진행 중' : '미시작'
  const accuracy = accuracyLabel(area)

  return (
    <article className="area-row">
      <Link className="area-row-main" to="/learning/$areaSlug" params={{ areaSlug: area.slug }} search={defaultLearningSearch}>
        <span className="area-row-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
        <span className="area-row-copy">
          <span className="area-row-title"><h2>{area.name}</h2><span>{area.topicCount}개 주제</span></span>
          <p>{area.description ?? '이 영역의 핵심 개념을 순서대로 학습하세요.'}</p>
          <span className="area-row-context">{area.publishedConceptCount}개 개념 · {area.publishedQuestionCount}개 문제{accuracy ? ` · ${accuracy}` : ''}</span>
        </span>
      </Link>
      <span className="area-row-progress" aria-label={`${stateLabel} · 학습 진행률 ${completion}%`}>
        <strong className="area-row-study-state">{stateLabel}</strong>
        {started ? (
          <>
            <span className="area-row-progress-label"><span>{area.completedConceptCount}/{area.publishedConceptCount}개 완료</span><span>{completion}%</span></span>
            <ProgressLine total={area.publishedConceptCount} started={area.startedConceptCount} completed={area.completedConceptCount} label={`${area.name} 진행`} />
          </>
        ) : (
          <span className="area-row-progress-label"><span>미시작</span><span aria-hidden="true">—</span></span>
        )}
      </span>
      <Link
        className="area-row-quiz"
        to="/quiz"
        search={{ ...defaultQuizSearch, areas: area.slug }}
        aria-label={`${area.name} 문제 풀기`}
      >
        문제 <span aria-hidden="true">→</span>
      </Link>
    </article>
  )
}

/** 전체 학습 영역 색인이다. 이어 읽기와 다음 개념 추천은 홈이 맡는다. */
export function LearningPage() {
  const areasQuery = useQuery({ queryKey: ['learning-areas'], queryFn: getLearningAreas })

  if (areasQuery.isPending) return <PageSkeleton rows={6} />
  if (areasQuery.isError) return <ErrorState onRetry={() => void areasQuery.refetch()} />

  const hasPublishedConcepts = areasQuery.data.some((area) => area.publishedConceptCount > 0)

  return (
    <section className="page-section learning-page">
      <header className="learning-index-header">
        <div>
          <p className="eyebrow">학습 색인</p>
          <h1>전체 학습 영역</h1>
          <p className="lead">영역을 선택하면 주제와 개념 순서가 이어집니다.</p>
        </div>
        <div className="learning-index-actions">
          <div className="learning-index-summary"><strong>{areasQuery.data.length}</strong><span>개 영역</span></div>
          <Link className="text-button" to="/bookmarks" search={defaultBookmarksSearch}>내 북마크 모아보기 →</Link>
        </div>
      </header>

      {!hasPublishedConcepts && <Link className="secondary-button" to="/settings/import">학습 콘텐츠 준비</Link>}

      {areasQuery.data.length === 0 ? (
        <EmptyState message="활성화된 학습 영역이 없습니다." />
      ) : (
        <div className="area-grid" id="learning-areas">
          {areasQuery.data.map((area, index) => <AreaRow key={area.id} area={area} index={index} />)}
        </div>
      )}
    </section>
  )
}
