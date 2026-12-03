import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { useQueries, useQuery } from '@tanstack/react-query'
import { EmptyState, ErrorState, PageSkeleton } from '../components/AsyncStates'
import { ProgressLine } from '../components/ProgressLine'
import { StatusIcon } from '../components/StatusIcon'
import {
  getConcepts,
  getLearningArea,
  getLearningAreaOutline,
  getLearningAreaUnderstanding,
  type ConceptUnderstandingPage,
  type LearningAreaOutlineConcept,
  type LearningStatus,
  type TopicSummary,
} from '../lib/learning-api'
import { defaultLearningSearch, type LearningSearch } from '../lib/learning-search'
import { csvParam, defaultQuizSearch } from '../lib/quiz-search'
import { chooseNextConcept, chooseReviewConcept } from '../lib/learning-next'

const PAGE_SIZE = 12

const assessmentLabels = {
  NOT_ENOUGH_EVIDENCE: '근거 부족',
  NEEDS_PRACTICE: '추가 연습 필요',
  DEVELOPING: '이해 근거 축적 중',
  CONSISTENT: '최근 정답 일관',
} as const

export function TopicUnderstandingResults({ data, onPageChange, titlesById = {} }: {
  data: ConceptUnderstandingPage
  onPageChange: (nextPage: number) => void
  titlesById?: Record<number, string>
}) {
  return (
    <>
      <div className="topic-understanding-rows">
        {data.items.map((item) => (
          <div className="topic-understanding-row" key={item.conceptId}>
            <Link to="/concepts/$conceptId" params={{ conceptId: String(item.conceptId) }}>{titlesById[item.conceptId] ?? `개념 #${item.conceptId}`} · 문제 근거 보기 →</Link>
            <strong>{assessmentLabels[item.assessmentStatus]}</strong>
            <span>{item.evidence.uniqueQuestions}개 서로 다른 문제 중 {item.evidence.correctQuestions}개 정답
              {' · '}확정 {item.evidence.finalizedAttempts}회
              {item.evidence.pendingSelfCheckCount > 0 ? ` · 자기채점 대기 ${item.evidence.pendingSelfCheckCount}회` : ''}
            </span>
          </div>
        ))}
      </div>
      {data.page.totalPages > 1 && (
        <nav className="topic-understanding-pagination" aria-label="문제 풀이 근거 페이지">
          <button className="secondary-button" type="button" disabled={!data.page.hasPrevious} onClick={() => onPageChange(data.page.page - 1)}>이전</button>
          <span>{data.page.page + 1} / {data.page.totalPages}</span>
          <button className="secondary-button" type="button" disabled={!data.page.hasNext} onClick={() => onPageChange(data.page.page + 1)}>다음</button>
        </nav>
      )}
    </>
  )
}

function TopicUnderstandingEvidence({ areaSlug, topicId, titlesById }: {
  areaSlug: string; topicId: number; titlesById: Record<number, string>
}) {
  const [expanded, setExpanded] = useState(false)
  const [page, setPage] = useState(0)
  const query = useQuery({
    queryKey: ['learning-area-understanding', areaSlug, topicId, page],
    queryFn: () => getLearningAreaUnderstanding(areaSlug, topicId, page),
    enabled: expanded,
  })
  return (
    <section className="topic-understanding-preview" aria-label="문제 풀이 이해도 근거">
      <button className="text-button" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? '문제 풀이 근거 접기' : '문제 풀이 근거 확인하기'} <span className="disclosure-chevron" aria-hidden="true" />
      </button>
      {expanded && (query.isPending ? (
        <p className="helper-text" role="status">문제 풀이 근거 불러오는 중…</p>
      ) : query.isError || !query.data ? (
        <div className="topic-understanding-error" role="alert">
          <span>문제 풀이 근거를 불러오지 못했습니다.</span>
          <button className="text-button" type="button" onClick={() => void query.refetch()}>다시 시도</button>
        </div>
      ) : query.data.items.length === 0 ? (
        <EmptyState message="이 주제에 표시할 개념이 없습니다." />
      ) : <TopicUnderstandingResults data={query.data} onPageChange={setPage} titlesById={titlesById} />)}
    </section>
  )
}

function topicIdFromHash() {
  const match = window.location.hash.match(/^#topic-(\d+)$/)
  return match ? Number(match[1]) : null
}

/** 한 주제를 펼침 목록 한 줄로 보여 주고, 펼치면 그 주제의 개념을 커리큘럼 순서로 나열한다. */
function TopicSection({ areaSlug, topic, index, concepts, open, current, onToggle }: {
  areaSlug: string
  topic: TopicSummary
  index: number
  concepts: LearningAreaOutlineConcept[]
  open: boolean
  current: boolean
  onToggle: (open: boolean) => void
}) {
  const reviewConcept = chooseReviewConcept(concepts)
  const started = topic.publishedConceptCount - topic.unseenCount
  return (
    <details className={`topic-section${current ? ' is-current' : ''}`} id={`topic-${topic.id}`} open={open}
      onToggle={(event) => onToggle(event.currentTarget.open)}>
      <summary className="topic-section-summary">
        <span className="topic-section-number">{String(index + 1).padStart(2, '0')}</span>
        <span className="topic-section-title">
          {current ? <h2 id="topic-index-heading">{topic.title}</h2> : <strong>{topic.title}</strong>}
          {current && <span className="topic-section-current">현재 주제</span>}
        </span>
        <span className="topic-section-progress">
          <span>{topic.completedConceptCount}/{topic.publishedConceptCount}</span>
          <ProgressLine total={topic.publishedConceptCount} started={started} completed={topic.completedConceptCount} label={`${topic.title} 진행`} />
        </span>
        <span className="disclosure-chevron" aria-hidden="true" />
      </summary>
      <div className="topic-section-body">
        {topic.description && <p className="topic-section-description">{topic.description}</p>}
        <div className="topic-section-actions">
          {concepts.length > 0
            ? <Link className="text-button topic-quiz-link" to="/quiz" search={{ ...defaultQuizSearch, concepts: csvParam(concepts.map((concept) => concept.id)) }}>이 주제 문제 풀기</Link>
            : <span className="helper-text">이 주제에는 공개된 개념이 아직 없습니다.</span>}
          <Link className="text-button" to="/learning/$areaSlug/topics/$topicId/focus" params={{ areaSlug, topicId: String(topic.id) }}>주제 집중 학습</Link>
          {reviewConcept && (
            <Link className="text-button topic-review-concept-link" to="/concepts/$conceptId" params={{ conceptId: String(reviewConcept.id) }}>
              복습 필요: {reviewConcept.title}
            </Link>
          )}
          <span className="topic-section-levels" aria-label="레벨별 개념 수">L1 {topic.level1Count} · L2 {topic.level2Count} · L3 {topic.level3Count}</span>
        </div>
        <ol className="concept-rows">
          {concepts.map((concept, conceptIndex) => (
            <li className="concept-row" key={concept.id}>
              <StatusIcon status={concept.learningStatus} />
              <Link className="concept-row-link" to="/concepts/$conceptId" params={{ conceptId: String(concept.id) }}>
                <span className="concept-row-index">{String(conceptIndex + 1).padStart(2, '0')}</span>
                <span className="concept-row-title">{concept.title}</span>
              </Link>
              <span className="concept-row-level">L{concept.level}</span>
              <Link className="concept-row-action" to="/compare" search={{ left: concept.id }} aria-label={`${concept.title} 다른 개념과 비교`}>비교</Link>
            </li>
          ))}
        </ol>
        {open && (
          <TopicUnderstandingEvidence
            areaSlug={areaSlug}
            topicId={topic.id}
            titlesById={Object.fromEntries(concepts.map((concept) => [concept.id, concept.title]))}
          />
        )}
      </div>
    </details>
  )
}

export function AreaPage() {
  const { areaSlug } = useParams({ from: '/learning/$areaSlug' })
  const search = useSearch({ from: '/learning/$areaSlug' })
  const navigate = useNavigate({ from: '/learning/$areaSlug' })
  const [hashTopicId, setHashTopicId] = useState<number | null>(() => topicIdFromHash())
  const [openTopicIds, setOpenTopicIds] = useState<Set<number> | null>(null)
  const updateSearch = (changes: Partial<LearningSearch>, replace = false) => navigate({
    replace,
    search: (previous) => ({ ...previous, ...changes }),
  })
  const hasActiveFilters = Boolean(
    search.topic
    || search.q
    || search.level !== 'all'
    || search.status !== 'ALL'
    || search.bookmarked === 'true'
    || search.sort !== 'curriculum',
  )
  const areaQuery = useQuery({
    queryKey: ['learning-area', areaSlug],
    queryFn: () => getLearningArea(areaSlug),
  })
  const firstOutlineQuery = useQuery({
    queryKey: ['learning-outline', areaSlug, 0],
    queryFn: () => getLearningAreaOutline(areaSlug, 0),
    enabled: !hasActiveFilters,
  })
  const outlinePageCount = firstOutlineQuery.data?.page.totalPages ?? 1
  const laterOutlineQueries = useQueries({
    queries: Array.from({ length: hasActiveFilters ? 0 : Math.max(0, outlinePageCount - 1) }, (_, index) => {
      const page = index + 1
      return {
        queryKey: ['learning-outline', areaSlug, page],
        queryFn: () => getLearningAreaOutline(areaSlug, page),
      }
    }),
  })
  const conceptsQuery = useQuery({
    queryKey: ['concepts', areaSlug, search],
    queryFn: () => getConcepts({
      area: areaSlug,
      topic: search.topic,
      level: search.level === 'all' ? undefined : Number(search.level),
      learningStatus: search.status === 'ALL' ? undefined : search.status as LearningStatus,
      bookmarked: search.bookmarked === 'true',
      q: search.q || undefined,
      page: search.page,
      size: PAGE_SIZE,
      sort: search.sort,
    }),
    enabled: hasActiveFilters,
  })

  useEffect(() => {
    const syncTopicFromHash = () => {
      const topicId = topicIdFromHash()
      setHashTopicId(topicId)
      if (topicId !== null) setOpenTopicIds((open) => new Set([...(open ?? []), topicId]))
    }
    window.addEventListener('hashchange', syncTopicFromHash)
    return () => window.removeEventListener('hashchange', syncTopicFromHash)
  }, [])

  if (areaQuery.isPending) return <PageSkeleton rows={5} />
  if (areaQuery.isError) return <ErrorState onRetry={() => void areaQuery.refetch()} />

  const area = areaQuery.data
  const page = conceptsQuery.data?.page
  const outlineQueries = [firstOutlineQuery, ...laterOutlineQueries]
  const outlineConcepts = outlineQueries.flatMap((query) => query.data?.items ?? [])
  const outlineIsPending = outlineQueries.some((query) => query.isPending)
  const outlineIsError = outlineQueries.some((query) => query.isError)
  const totalConcepts = area.topics.reduce((total, topic) => total + topic.publishedConceptCount, 0)
  const completedConcepts = area.topics.reduce((total, topic) => total + topic.completedConceptCount, 0)
  const startedConcepts = area.topics.reduce((total, topic) => total + topic.publishedConceptCount - topic.unseenCount, 0)
  const preferredTopic = area.topics.find((topic) => topic.learningCount > 0)
    ?? area.topics.find((topic) => topic.unseenCount > 0)
    ?? area.topics.find((topic) => topic.reviewNeededCount > 0)
    ?? area.topics[0]
  const currentTopic = area.topics.find((topic) => topic.id === hashTopicId) ?? preferredTopic
  const conceptsByTopic = (topicId: number) => outlineConcepts.filter((concept) => concept.topicId === topicId)
  const currentTopicConcepts = currentTopic ? conceptsByTopic(currentTopic.id) : []
  const nextConcept = chooseNextConcept(currentTopicConcepts)
  const isOpen = (topicId: number) => openTopicIds ? openTopicIds.has(topicId) : topicId === currentTopic?.id
  const toggleTopic = (topicId: number, open: boolean) => setOpenTopicIds((previous) => {
    const next = new Set(previous ?? (currentTopic ? [currentTopic.id] : []))
    if (open) next.add(topicId)
    else next.delete(topicId)
    return next
  })

  return (
    <section className="page-section area-map-page">
      <nav className="breadcrumb" aria-label="탐색 경로">
        <Link to="/learning" search={defaultLearningSearch}>학습</Link>
        <span>/</span>
        <strong>{area.name}</strong>
      </nav>

      <header className="area-map-header">
        <div className="area-map-heading">
          <h1>{area.name}</h1>
          <p className="lead">{area.description ?? '이 영역의 개념을 순서대로 학습하세요.'}</p>
        </div>
        {nextConcept && (
          <Link className="primary-button area-next-action" to="/concepts/$conceptId" params={{ conceptId: String(nextConcept.id) }}>
            <span>{nextConcept.learningStatus === 'LEARNING' ? '학습 중인 개념 이어가기' : '다음 개념 읽기'}</span>
            <strong>{nextConcept.title}</strong>
          </Link>
        )}
        <div className="area-map-progress">
          <span className="area-map-counts">{area.topics.length}개 주제 · {totalConcepts}개 개념 · {completedConcepts}개 완료</span>
          <ProgressLine total={totalConcepts} started={startedConcepts} completed={completedConcepts} label={`${area.name} 진행`} showLegend />
          <Link className="text-button guide-quiz-link" to="/quiz" search={{ ...defaultQuizSearch, areas: area.slug }}>
            이 영역 문제 풀기 <span aria-hidden="true">→</span>
          </Link>
        </div>
      </header>

      <details className="concept-filter-disclosure area-map-filters" open={hasActiveFilters}>
        <summary>
          <strong>개념 찾기</strong>
          <span>{hasActiveFilters ? '필터 적용 중' : '검색·레벨·상태·정렬'} <span className="disclosure-chevron" aria-hidden="true" /></span>
        </summary>
        <div className="filter-panel" aria-label="개념 필터">
          <label>
            검색
            <input
              type="search"
              value={search.q}
              placeholder="제목 또는 요약"
              onChange={(event) => void updateSearch({ q: event.target.value, page: 0 }, true)}
            />
          </label>
          <label>
            주제
            <select
              value={search.topic ?? ''}
              onChange={(event) => void updateSearch({
                topic: event.target.value ? Number(event.target.value) : undefined,
                page: 0,
              })}
            >
              <option value="">모든 주제</option>
              {area.topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
            </select>
          </label>
          <label>
            레벨
            <select value={search.level} onChange={(event) => void updateSearch({ level: event.target.value as LearningSearch['level'], page: 0 })}>
              <option value="all">모든 레벨</option>
              <option value="1">레벨 1</option>
              <option value="2">레벨 2</option>
              <option value="3">레벨 3</option>
            </select>
          </label>
          <label>
            진행 상태
            <select value={search.status} onChange={(event) => void updateSearch({ status: event.target.value as LearningSearch['status'], page: 0 })}>
              <option value="ALL">전체 상태</option>
              <option value="UNSEEN">미학습</option>
              <option value="LEARNING">학습 중</option>
              <option value="COMPLETED">완료</option>
              <option value="REVIEW_NEEDED">복습 필요</option>
            </select>
          </label>
          <label>
            정렬
            <select value={search.sort} onChange={(event) => void updateSearch({ sort: event.target.value as LearningSearch['sort'], page: 0 })}>
              <option value="curriculum">커리큘럼 순서</option>
              <option value="title">제목순</option>
              <option value="updated">최근 수정순</option>
              <option value="viewed">최근 학습순</option>
            </select>
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={search.bookmarked === 'true'}
              onChange={(event) => void updateSearch({ bookmarked: event.target.checked ? 'true' : 'false', page: 0 })}
            />
            북마크한 개념만
          </label>
          {hasActiveFilters && (
            <button className="text-button" type="button" onClick={() => void navigate({ search: defaultLearningSearch })}>필터 초기화</button>
          )}
        </div>
      </details>

      {!hasActiveFilters && (
        <section className="topic-map" aria-label={`${area.name} 커리큘럼`}>
          {area.topics.length === 0 ? (
            <EmptyState message="아직 등록된 주제가 없습니다." />
          ) : outlineIsPending ? (
            <div className="topic-outline-loading" role="status">학습 순서를 불러오는 중…</div>
          ) : outlineIsError ? (
            <ErrorState onRetry={() => void Promise.all(outlineQueries.map((query) => query.refetch()))} />
          ) : area.topics.map((topic, index) => (
            <TopicSection
              key={topic.id}
              areaSlug={area.slug}
              topic={topic}
              index={index}
              concepts={conceptsByTopic(topic.id)}
              open={isOpen(topic.id)}
              current={topic.id === currentTopic?.id}
              onToggle={(open) => toggleTopic(topic.id, open)}
            />
          ))}
        </section>
      )}

      {hasActiveFilters && conceptsQuery.isPending ? <PageSkeleton rows={4} /> : hasActiveFilters && conceptsQuery.isError ? (
        <ErrorState onRetry={() => void conceptsQuery.refetch()} />
      ) : hasActiveFilters && conceptsQuery.data?.items.length === 0 ? (
        <EmptyState message="현재 필터에 맞는 공개 개념이 없습니다." />
      ) : hasActiveFilters && conceptsQuery.data ? (
        <>
          <div className="concept-list-heading">
            <h2>검색된 개념</h2>
            <span className="result-count">{page?.totalElements ?? 0}개</span>
          </div>
          <ol className="concept-rows concept-rows-filtered">
            {conceptsQuery.data.items.map((concept) => (
              <li className="concept-row" key={concept.id}>
                <StatusIcon status={concept.learningStatus} />
                <Link className="concept-row-link" to="/concepts/$conceptId" params={{ conceptId: String(concept.id) }}>
                  <span className="concept-row-title">{concept.title}</span>
                  <span className="concept-row-topic">{concept.topicTitle}{concept.bookmarked ? ' · ★ 북마크' : ''}</span>
                </Link>
                <span className="concept-row-level">L{concept.level}</span>
                <Link className="concept-row-action" to="/compare" search={{ left: concept.id }} aria-label={`${concept.title} 다른 개념과 비교`}>비교</Link>
              </li>
            ))}
          </ol>
          {page && page.totalPages > 1 && <div className="pagination" aria-label="개념 페이지네이션">
            <button className="secondary-button" type="button" disabled={!page.hasPrevious} onClick={() => void updateSearch({ page: search.page - 1 })}>
              이전
            </button>
            <span>{page.page + 1} / {page.totalPages}</span>
            <button className="secondary-button" type="button" disabled={!page.hasNext} onClick={() => void updateSearch({ page: search.page + 1 })}>
              다음
            </button>
          </div>}
        </>
      ) : null}
    </section>
  )
}

