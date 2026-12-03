import { useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ErrorState, PageSkeleton } from '../components/AsyncStates'
import { getAuthSession } from '../lib/auth-api'
import {
  WRONG_REASON_OPTIONS,
  formatWrongReason,
  getWrongNotes,
  type WrongAnswerAnalysisStatus,
  type WrongNoteStatus,
  type WrongReasonCategory,
} from '../lib/wrong-note-api'
import type { QuestionDifficulty } from '../lib/quiz-api'
import { getLearningArea, getLearningAreas } from '../lib/learning-api'
import {
  withWrongNoteArea,
  countAdvancedWrongNoteFilters,
  withWrongNoteFilter,
  withWrongNotePage,
  type WrongNoteFilterKey,
} from '../lib/wrong-note-search'
import { compactMarkdownPreview } from '../lib/markdown'
import { defaultQuizSearch } from '../lib/quiz-search'
import { defaultWrongNoteSearch } from '../lib/wrong-note-search'
import { wrongNoteReviewLabel } from '../lib/wrong-note-display'

const analysisLabels: Record<Exclude<WrongAnswerAnalysisStatus, 'PROVIDER_NOT_CONFIGURED'>, string> = {
  NOT_REQUESTED: 'AI 미요청',
  PENDING: 'AI 대기 중',
  PROCESSING: 'AI 분석 중',
  COMPLETED: 'AI 완료',
  FAILED: 'AI 실패',
}

const wrongNoteStatusLabels: Record<WrongNoteStatus, string> = { ACTIVE: '진행 중', MASTERED: '정리 완료' }
const sortLabels = { RECENT: '최근 오답', WRONG_COUNT: '오답 많은 순', REVIEW_DUE: '복습 임박 순' }
import { QUESTION_DIFFICULTIES, formatQuestionDifficulty } from '../lib/question-difficulty'
const questionTypeLabels = { MULTIPLE_CHOICE: '객관식', SHORT_ANSWER: '단답형', DESCRIPTIVE: '서술형', SCENARIO: '시나리오' }

type WrongNoteSegment = 'DUE' | 'SCHEDULED' | 'MASTERED' | 'ALL'

const wrongNoteSegments: { value: WrongNoteSegment; label: string }[] = [
  { value: 'DUE', label: '지금 복습할 것' },
  { value: 'SCHEDULED', label: '예약됨' },
  { value: 'MASTERED', label: '정리 완료' },
  { value: 'ALL', label: '전체' },
]

function activeWrongNoteSegment(status: string, review: string): WrongNoteSegment {
  if (status === 'MASTERED' || review === 'MASTERED') return 'MASTERED'
  if (review === 'DUE') return 'DUE'
  if (review === 'SCHEDULED') return 'SCHEDULED'
  return 'ALL'
}

function FilterChoice({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return <button className={`filter-choice${selected ? ' selected' : ''}`} type="button" aria-pressed={selected} onClick={onClick}>{label}</button>
}

function ConceptContext({ concepts }: { concepts: { id: number; title: string; areaName: string; level: number }[] }) {
  if (concepts.length === 0) return <p className="concept-context-empty">연결된 개념이 없습니다.</p>
  return (
    <div className="concept-context-list">
      {concepts.map((concept) => (
        <Link key={concept.id} to="/concepts/$conceptId" params={{ conceptId: String(concept.id) }}>
          <span>{concept.title}</span>
          <small>{concept.areaName} · 레벨 {concept.level}</small>
        </Link>
      ))}
    </div>
  )
}

export function WrongNotesPage() {
  const search = useSearch({ from: '/wrong-notes' })
  const navigate = useNavigate({ from: '/wrong-notes' })
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(() => countAdvancedWrongNoteFilters(search) > 0)
  const sessionQuery = useQuery({
    queryKey: ['auth-session'],
    queryFn: getAuthSession,
    retry: false,
    staleTime: 5 * 60 * 1000,
  })
  const aiAvailable = sessionQuery.data?.mode === 'LOCAL'
  const effectiveAnalysis = aiAvailable ? search.analysis : 'ALL'
  const query = useQuery({
    queryKey: ['wrong-notes', search, { aiAvailable }],
    queryFn: () => getWrongNotes({
      page: search.page,
      size: 20,
      area: search.area || undefined,
      topic: search.topic ? Number(search.topic) : undefined,
      level: search.level ? Number(search.level) : undefined,
      difficulty: (search.difficulty || undefined) as QuestionDifficulty | undefined,
      status: (search.status || undefined) as WrongNoteStatus | undefined,
      reason: (search.reason || undefined) as WrongReasonCategory | undefined,
      review: search.review,
      analysis: effectiveAnalysis as Exclude<WrongAnswerAnalysisStatus, 'PROVIDER_NOT_CONFIGURED'>,
      sort: search.sort,
    }),
  })
  const areasQuery = useQuery({ queryKey: ['learning-areas'], queryFn: getLearningAreas })
  const topicsQuery = useQuery({
    queryKey: ['learning-area', search.area],
    queryFn: () => getLearningArea(search.area),
    enabled: Boolean(search.area),
  })

  if (query.isPending) return <PageSkeleton rows={5} />
  if (query.isError) return <ErrorState message="오답 노트를 불러오지 못했습니다." onRetry={() => void query.refetch()} />

  const updateFilter = (key: WrongNoteFilterKey, value: string) => void navigate({
    search: (current) => withWrongNoteFilter(current, key, value),
  })
  const updateSegment = (segment: WrongNoteSegment) => void navigate({
    search: (current) => {
      if (segment === 'DUE') return { ...current, status: '', review: 'DUE', page: 0 }
      if (segment === 'SCHEDULED') return { ...current, status: '', review: 'SCHEDULED', page: 0 }
      if (segment === 'MASTERED') return { ...current, status: 'MASTERED', review: 'ALL', page: 0 }
      return { ...current, status: '', review: 'ALL', page: 0 }
    },
  })
  const currentSegment = activeWrongNoteSegment(search.status, search.review)
  const updateArea = (value: string) => void navigate({
    search: (current) => withWrongNoteArea(current, value),
  })
  const updatePage = (page: number) => void navigate({
    search: (current) => withWrongNotePage(current, page),
  })
  const effectiveSearch = aiAvailable ? search : { ...search, analysis: 'ALL' }
  const advancedFilterCount = countAdvancedWrongNoteFilters(effectiveSearch)
  const hasFilterSelection = Boolean(
    search.status
    || search.review !== 'ALL'
    || search.sort !== 'RECENT'
    || advancedFilterCount > 0,
  )
  const showFilters = query.data.page.totalElements > 0 || hasFilterSelection

  return (
    <section className="page-section wrong-notes-page">
      <div className="page-heading"><div><p className="eyebrow">오답 복습</p><h1>오답 노트</h1><p className="lead">틀린 문제를 다시 이해하고, 다음 복습 시점까지 이어가세요.</p></div><span className="result-count">{query.data.page.totalElements}개</span></div>
      {showFilters && <div className="wrong-note-filters">
        <div className="wrong-note-filter-toolbar">
          <div className="wrong-note-filter-cluster wrong-note-segment-bar" role="group" aria-label="오답 보기">
            {wrongNoteSegments.map((segment) => (
              <FilterChoice
                key={segment.value}
                label={segment.label}
                selected={currentSegment === segment.value}
                onClick={() => updateSegment(segment.value)}
              />
            ))}
          </div>
          <label className="wrong-note-sort-control">정렬
            <select value={search.sort} onChange={(event) => updateFilter('sort', event.target.value)}>
              {(Object.entries(sortLabels) as [keyof typeof sortLabels, string][]).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <button className="secondary-button wrong-note-filter-toggle" type="button" aria-expanded={advancedFiltersOpen} onClick={() => setAdvancedFiltersOpen((open) => !open)}>
            {advancedFiltersOpen ? '상세 필터 닫기' : '상세 필터'}{advancedFilterCount > 0 && <span className="filter-active-count">{advancedFilterCount}</span>}
          </button>
        </div>
        {advancedFiltersOpen && <fieldset className="filter-group wrong-note-advanced-filters">
          <legend>상세 필터</legend>
          <div className="filter-group-fields">
            <label>학습 영역
              <select value={search.area} onChange={(event) => updateArea(event.target.value)} disabled={areasQuery.isPending || areasQuery.isError}>
                <option value="">모든 영역</option>
                {areasQuery.data?.map((area) => <option key={area.id} value={area.slug}>{area.name}</option>)}
              </select>
            </label>
            <label>주제
              <select value={search.topic} onChange={(event) => updateFilter('topic', event.target.value)} disabled={!search.area || topicsQuery.isPending || topicsQuery.isError}>
                <option value="">모든 주제</option>
                {topicsQuery.data?.topics.map((topic) => <option key={topic.id} value={String(topic.id)}>{topic.title}</option>)}
              </select>
            </label>
            <label>레벨
              <select value={search.level} onChange={(event) => updateFilter('level', event.target.value)}>
                <option value="">모든 레벨</option><option value="1">레벨 1</option><option value="2">레벨 2</option><option value="3">레벨 3</option>
              </select>
            </label>
            <label>난이도
              <select value={search.difficulty} onChange={(event) => updateFilter('difficulty', event.target.value)}>
                <option value="">모든 난이도</option>
                {QUESTION_DIFFICULTIES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
            </label>
            <label>오답 원인
              <select value={search.reason ?? ''} onChange={(event) => updateFilter('reason', event.target.value)}>
                <option value="">모든 원인</option>
                {WRONG_REASON_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </label>
            {aiAvailable && <label>AI 분석
              <select value={search.analysis} onChange={(event) => updateFilter('analysis', event.target.value)}><option value="ALL">전체</option><option value="NOT_REQUESTED">미요청</option><option value="PENDING">대기 중</option><option value="PROCESSING">분석 중</option><option value="COMPLETED">완료</option><option value="FAILED">실패</option></select>
            </label>}
          </div>
        </fieldset>}
      </div>}
      {query.data.items.length === 0 ? <div className="state-card wrong-note-empty"><span className="empty-state-icon" aria-hidden="true">↺</span><strong>{hasFilterSelection ? '조건에 맞는 오답 노트가 없습니다.' : '아직 오답 노트가 없습니다.'}</strong><span>{hasFilterSelection ? '필터를 조정하거나 전체 오답으로 돌아가 보세요.' : '문제를 제출하면 틀린 문제가 이곳에 쌓이고, 다음 복습 시점까지 이어집니다.'}</span>{hasFilterSelection
  ? <Link className="secondary-button" to="/wrong-notes" search={defaultWrongNoteSearch}>전체 오답 보기</Link>
  : <Link className="primary-button" to="/quiz" search={defaultQuizSearch}>문제 풀러 가기 <span aria-hidden="true">→</span></Link>}</div> : <div className="concept-list">{query.data.items.map((item) => <article className="concept-list-item wrong-note-list-item" key={item.questionId}><div className="concept-list-main"><h3><Link className="wrong-note-question-link" to="/wrong-notes/$questionId" params={{ questionId: String(item.questionId) }}>{compactMarkdownPreview(item.promptMarkdown)}</Link></h3><ConceptContext concepts={item.concepts} /><div className="wrong-note-row-meta"><span>{questionTypeLabels[item.questionType]} · {formatQuestionDifficulty(item.difficulty)}</span><span className={`state-badge state-${item.status.toLowerCase()}`}>{wrongNoteStatusLabels[item.status]}</span>{item.reasonCategory && <span className="state-badge wrong-reason-badge">{formatWrongReason(item.reasonCategory)}</span>}{aiAvailable && item.aiAnalysisStatus !== 'NOT_REQUESTED' && <span className={`state-badge ai-state-${item.aiAnalysisStatus.toLowerCase()}`}>{analysisLabels[item.aiAnalysisStatus]}</span>}</div></div><div className="wrong-note-metrics"><strong>오답 {item.wrongCount}회</strong><span>{wrongNoteReviewLabel(item.reviewStatus, item.dueAt)}</span><span>최근 오답 {new Date(item.lastWrongAt).toLocaleDateString('ko-KR')}</span><Link className="wrong-note-row-action" to="/wrong-notes/$questionId" params={{ questionId: String(item.questionId) }}>오답 기록 열기 →</Link></div></article>)}</div>}
      {query.data.page.totalPages > 1 && <div className="pagination"><button className="secondary-button" type="button" disabled={!query.data.page.hasPrevious} onClick={() => updatePage(Math.max(0, search.page - 1))}>이전</button><span>{search.page + 1} / {query.data.page.totalPages}</span><button className="secondary-button" type="button" disabled={!query.data.page.hasNext} onClick={() => updatePage(search.page + 1)}>다음</button></div>}
    </section>
  )
}
