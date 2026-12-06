import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSessionMutation } from '../lib/use-session-mutation'
import { EmptyState, ErrorState, PageSkeleton } from '../components/AsyncStates'
import { ConceptArticleToc, CompactConceptArticleToc, useConceptArticleToc, type ArticleTocProps } from '../components/ConceptArticleToc'
import { Drawer } from '../components/Drawer'
import { TopicContentsDrawerList } from '../components/TopicContentsDrawerList'
import { TopicSessionBar } from '../components/TopicSessionBar'
import { BookmarkCategoryPicker } from '../components/BookmarkCategoryPicker'
import { ConceptReferences } from '../components/ConceptReferences'
import { InterviewRecallSection } from '../components/InterviewRecallSection'
import { ActiveRecallSection } from '../components/ActiveRecallSection'
import { MarkdownContent } from '../components/MarkdownContent'
import { useToast } from '../components/toast/ToastProvider'
import { extractInterviewSection } from '../lib/interview-section'
import { appendInterviewDraftToNote } from '../lib/interview-practice'
import {
  getConcept,
  getConceptUnderstanding,
  recordConceptView,
  updateConceptProgress,
  type ConceptDetail as ConceptDetailModel,
  type ConceptAssessmentStatus,
  type LearningStatus,
} from '../lib/learning-api'
import { defaultLearningSearch } from '../lib/learning-search'
import { defaultQuizSearch } from '../lib/quiz-search'
import { useConceptNotePersistence } from '../lib/use-concept-note-persistence'

const learningStatusLabels: Record<LearningStatus, string> = {
  UNSEEN: '미학습',
  LEARNING: '학습 중',
  COMPLETED: '학습 완료',
  REVIEW_NEEDED: '복습 필요',
}


const assessmentLabels: Record<ConceptAssessmentStatus, string> = {
  NOT_ENOUGH_EVIDENCE: '판단할 문제 근거가 아직 부족합니다',
  NEEDS_PRACTICE: '추가 문제 풀이가 필요합니다',
  DEVELOPING: '문제 풀이 근거가 쌓이고 있습니다',
  CONSISTENT: '최근 정답 근거가 비교적 일관됩니다',
}

export function ConceptUnderstandingSection({ conceptId }: { conceptId: number }) {
  const query = useQuery({
    queryKey: ['concept-understanding', conceptId],
    queryFn: () => getConceptUnderstanding(conceptId),
  })

  return (
    <section className="detail-section concept-understanding-section" aria-labelledby="concept-understanding-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">문제 풀이 근거</p>
          <h2 id="concept-understanding-title">실제 정답으로 확인하기</h2>
        </div>
      </div>
      <p className="helper-text">읽기 완료·복습 필요는 학습 행동 기록입니다. 아래 수치는 연결된 문제의 확정 채점을 기반으로 한 참고 정보이며 완전한 숙달 판정이 아닙니다.</p>
      {query.isPending ? (
        <p className="helper-text" role="status">채점 근거 불러오는 중…</p>
      ) : query.isError || !query.data ? (
        <div className="concept-understanding-error" role="alert">
          <span>채점 근거를 불러오지 못했습니다. 읽기와 노트 작성은 계속할 수 있습니다.</span>
          <button className="text-button" type="button" onClick={() => void query.refetch()}>다시 시도</button>
        </div>
      ) : (
        <div className="concept-understanding-data">
          <strong>{assessmentLabels[query.data.assessmentStatus]}</strong>
          <p>
            최근 서로 다른 문제 {query.data.evidence.uniqueQuestions}개 중 {query.data.evidence.correctQuestions}개 정답
            {query.data.assessmentStatus !== 'NOT_ENOUGH_EVIDENCE' && query.data.recentAccuracyPercent !== null
              ? ` · 최근 정답 비율 ${Math.round(query.data.recentAccuracyPercent)}%` : ''}
          </p>
          <span className="helper-text">
            전체 확정 풀이 {query.data.evidence.finalizedAttempts}회 · 자기채점 대기 {query.data.evidence.pendingSelfCheckCount}회
            {' · '}표본은 서로 다른 최근 문제 최대 10개, 최소 3개부터 추세 분류
          </span>
          <p className="helper-text">
            하나의 문제가 여러 개념과 연결될 수 있으므로 이 수치는 해당 개념만의 실력을 분리 측정한 값이 아닙니다.
          </p>
        </div>
      )}
    </section>
  )
}

function ConceptContent({ data, conceptId, tocProps }: { data: ConceptDetailModel; conceptId: number; tocProps: ArticleTocProps }) {
  const { noteContent, noteState, updateNote, flushNote } = useConceptNotePersistence(conceptId, data.personalNote?.content ?? '')
  const { bodyMarkdown, interview } = extractInterviewSection(data.contentMarkdown)
  const isCompleted = data.progress.learningStatus === 'COMPLETED'
  const [drawer, setDrawer] = useState<'topic' | 'note' | null>(null)

  useEffect(() => {
    const openNoteWithKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (event.key !== 'n' && event.key !== 'N') return
      if (event.ctrlKey || event.metaKey || event.altKey || target?.closest('input, textarea, select, [contenteditable="true"]')) return
      event.preventDefault()
      setDrawer('note')
    }
    window.addEventListener('keydown', openNoteWithKey)
    return () => window.removeEventListener('keydown', openNoteWithKey)
  }, [])

  const completionTitle = isCompleted ? '문제로 이해를 확인해보세요.' : '읽은 내용을 학습 기록에 남기세요.'

  return (
    <>
      <header className="concept-header concept-reader-header">
        <div className="concept-reader-tools" aria-label="학습 도구">
          <button className="text-button" type="button" aria-haspopup="dialog" onClick={() => setDrawer('topic')}>≡ 주제 목차</button>
          <button className="text-button" type="button" aria-haspopup="dialog" aria-keyshortcuts="N" onClick={() => setDrawer('note')}>
            ✎ 노트{noteContent.trim() ? ' (작성됨)' : ''}
          </button>
          <BookmarkButton conceptId={conceptId} bookmarked={data.progress.bookmarked} />
        </div>
        <h1>{data.title}</h1>
        {data.summary && <p className="lead">{data.summary}</p>}
        <div className="concept-reader-meta" aria-label="개념 정보">
          <span>{data.area.name} · {data.topic.title}</span>
          <span>레벨 {data.level}</span>
          <span>{learningStatusLabels[data.progress.learningStatus]}</span>
        </div>
      </header>

      <CompactConceptArticleToc {...tocProps} />

      <article id="concept-reading-start" className="concept-reading-content" aria-label={`${data.title} 학습 노트`}>
        <MarkdownContent dedupeLeadingHeading={data.title}>{bodyMarkdown}</MarkdownContent>
      </article>

      <section className="concept-finish" id="learning-actions" aria-labelledby="learning-actions-title">
        <div className="concept-finish-heading">
          <p className="eyebrow">학습 마무리</p>
          <h2 id="learning-actions-title">{completionTitle}</h2>
        </div>
        <div className="concept-finish-actions" aria-label="개념 학습 동작">
          <ProgressActionButton conceptId={conceptId} status="COMPLETED" label="학습 완료" active={isCompleted} primary={!isCompleted} />
          <ProgressActionButton conceptId={conceptId} status="REVIEW_NEEDED" label="복습 필요" active={data.progress.learningStatus === 'REVIEW_NEEDED'} />
          <Link
            className={`${isCompleted ? 'primary-button' : 'secondary-button'} concept-quiz-action`}
            to="/quiz"
            search={{ ...defaultQuizSearch, areas: data.area.slug, concepts: String(conceptId) }}
          >
            이 개념 문제 풀기
          </Link>
        </div>
        {data.progress.bookmarked && <BookmarkCategoryPicker conceptId={conceptId} />}
        <details className="concept-finish-disclosure">
          <summary>문제 풀이 근거 <span className="disclosure-chevron" aria-hidden="true" /></summary>
          <ConceptUnderstandingSection conceptId={conceptId} />
        </details>
        <details className="concept-finish-disclosure">
          <summary>스스로 설명해 보기 <span className="disclosure-chevron" aria-hidden="true" /></summary>
          <ActiveRecallSection key={data.contentKey} contentKey={data.contentKey} bodyMarkdown={bodyMarkdown} />
        </details>
        {interview && (
          <details className="concept-finish-disclosure">
            <summary>{interview.title} <span className="disclosure-chevron" aria-hidden="true" /></summary>
            <InterviewRecallSection
              section={interview}
              contentKey={data.contentKey}
              conceptId={conceptId}
              areaSlug={data.area.slug}
              relatedConcepts={data.relatedConcepts}
              noteState={noteState}
              onCopyToNote={(question, answer) => {
                const next = appendInterviewDraftToNote(noteContent, question, answer)
                if (next !== noteContent) updateNote(next)
              }}
            />
          </details>
        )}
      </section>

      <details className="concept-references-disclosure" id="references">
        <summary>함께 볼 자료 <span className="result-count">{data.references.length}</span> <span className="disclosure-chevron" aria-hidden="true" /></summary>
        {data.references.length === 0 ? <EmptyState message="등록된 참고 자료가 없습니다." /> : (
          <ConceptReferences references={data.references} />
        )}
      </details>

      <nav className="concept-sequence-nav" aria-label="이전 다음 개념">
        {data.previous
          ? <Link to="/concepts/$conceptId" params={{ conceptId: String(data.previous.id) }}><span>← 이전 개념</span><strong>{data.previous.title}</strong></Link>
          : <span />}
        <Link className="concept-sequence-compare" to="/compare" search={{ left: conceptId }}>다른 개념과 비교</Link>
        {data.next
          ? <Link className="next" to="/concepts/$conceptId" params={{ conceptId: String(data.next.id) }}><span>다음 개념 →</span><strong>{data.next.title}</strong></Link>
          : <span />}
      </nav>

      <Drawer open={drawer === 'topic'} onClose={() => setDrawer(null)} title="주제 목차" titleId="topic-contents-title" side="left">
        <TopicContentsDrawerList concept={data} />
      </Drawer>
      <Drawer open={drawer === 'note'} onClose={() => { flushNote(); setDrawer(null) }} title="개인 노트" titleId="personal-note-title">
        <section className="personal-note-section" id="personal-note" aria-label="개인 노트">
          <textarea
            className="note-editor"
            data-autofocus
            value={noteContent}
            aria-label="개인 노트"
            placeholder="헷갈린 점, 다시 볼 이유, 내 말로 정리한 내용을 남겨보세요."
            onChange={(event) => updateNote(event.target.value)}
          />
          <div className="note-footer">
            <span className={`save-state ${noteState}`} role="status">
              {noteState === 'saving' ? '저장 중' : noteState === 'error' ? '저장 실패' : '저장됨'}
            </span>
            {noteState === 'error' && <button className="text-button" type="button" onClick={flushNote}>다시 저장</button>}
            <span className="helper-text">자동 저장 · Ctrl/Cmd+S 즉시 저장 · N으로 열기</span>
          </div>
        </section>
      </Drawer>
    </>
  )
}

function BookmarkButton({ conceptId, bookmarked }: { conceptId: number; bookmarked: boolean }) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const mutation = useSessionMutation({
    mutationFn: () => updateConceptProgress(conceptId, { bookmarked: !bookmarked }),
    onSuccess: () => {
      showToast('success', bookmarked ? '북마크를 해제했습니다.' : '북마크에 추가했습니다.')
      void queryClient.invalidateQueries({ queryKey: ['concept', conceptId] })
      void queryClient.invalidateQueries({ queryKey: ['concepts'] })
      void queryClient.invalidateQueries({ queryKey: ['learning-areas'] })
      void queryClient.invalidateQueries({ queryKey: ['learning-area'] })
      void queryClient.invalidateQueries({ queryKey: ['learning-outline'] })
      void queryClient.invalidateQueries({ queryKey: ['bookmark-categories'] })
      void queryClient.invalidateQueries({ queryKey: ['bookmark-assignment', conceptId] })
    },
    onError: () => showToast('error', '북마크 저장에 실패했습니다.'),
  })
  return (
    <button className="text-button concept-bookmark-button" type="button" aria-pressed={bookmarked} disabled={mutation.isPending} onClick={() => mutation.mutate()}>
      {mutation.isPending ? '저장 중' : bookmarked ? '북마크 해제' : '북마크'}
    </button>
  )
}

function ProgressActionButton({
  conceptId,
  status,
  label,
  active = false,
  primary = false,
}: {
  conceptId: number
  status: Exclude<LearningStatus, 'UNSEEN'>
  label: string
  active?: boolean
  primary?: boolean
}) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const mutation = useSessionMutation({
    mutationFn: () => updateConceptProgress(conceptId, { status }),
    onSuccess: () => {
      showToast('success', status === 'COMPLETED' ? '완료 상태를 저장했습니다.' : '복습 필요 상태를 저장했습니다.')
      void queryClient.invalidateQueries({ queryKey: ['concept', conceptId] })
      void queryClient.invalidateQueries({ queryKey: ['concepts'] })
      void queryClient.invalidateQueries({ queryKey: ['learning-areas'] })
      void queryClient.invalidateQueries({ queryKey: ['learning-area'] })
      void queryClient.invalidateQueries({ queryKey: ['learning-outline'] })
    },
    onError: () => showToast('error', '학습 상태 저장에 실패했습니다.'),
  })
  return (
    <button
      className={`${primary ? 'primary-button' : 'secondary-button'} concept-status-button${active ? ' active' : ''}`}
      type="button"
      aria-pressed={active}
      disabled={mutation.isPending || active}
      onClick={() => mutation.mutate()}
    >
      {mutation.isPending ? '저장 중' : label}
    </button>
  )
}

export function ConceptPage() {
  const { conceptId: conceptIdParam } = useParams({ from: '/concepts/$conceptId' })
  const conceptId = Number(conceptIdParam)
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const viewedConceptRef = useRef<number | null>(null)
  const conceptQuery = useQuery({
    queryKey: ['concept', conceptId],
    queryFn: () => getConcept(conceptId),
    enabled: Number.isSafeInteger(conceptId) && conceptId > 0,
  })
  const viewMutation = useSessionMutation({
    mutationFn: () => recordConceptView(conceptId),
    onSuccess: (progress) => {
      queryClient.setQueryData<ConceptDetailModel>(['concept', conceptId], (current) =>
        current ? { ...current, progress } : current,
      )
      void queryClient.invalidateQueries({ queryKey: ['learning-areas'] })
      void queryClient.invalidateQueries({ queryKey: ['concepts'] })
      void queryClient.invalidateQueries({ queryKey: ['learning-outline'] })
    },
    onError: () => showToast('error', '개념 조회 상태를 저장하지 못했습니다.'),
  })

  useEffect(() => {
    if (conceptQuery.data && viewedConceptRef.current !== conceptId) {
      viewedConceptRef.current = conceptId
      viewMutation.mutate()
    }
  }, [conceptId, conceptQuery.data, viewMutation])

  useEffect(() => {
    if (conceptQuery.data) document.title = `${conceptQuery.data.title} · CSForge`
    return () => { document.title = 'CSForge' }
  }, [conceptQuery.data])

  if (!Number.isSafeInteger(conceptId) || conceptId <= 0) return <ErrorState message="유효하지 않은 개념입니다." onRetry={() => window.history.back()} />
  if (conceptQuery.isPending) return <PageSkeleton rows={6} />
  if (conceptQuery.isError || !conceptQuery.data) return <ErrorState message="개념을 불러오지 못했습니다." onRetry={() => void conceptQuery.refetch()} />

  return <ConceptReaderLayout data={conceptQuery.data} conceptId={conceptId} />
}

function ConceptReaderLayout({ data, conceptId }: { data: ConceptDetailModel; conceptId: number }) {
  const { headings, activeId, navigateToHeading } = useConceptArticleToc(conceptId, data.contentMarkdown)
  const tocProps = { headings, activeId, onNavigate: navigateToHeading }
  useEffect(() => {
    if (window.location.hash === '#learning-actions') document.getElementById('learning-actions')?.scrollIntoView()
  }, [conceptId])

  return (
    <div className={`concept-reader-layout${headings.length >= 2 ? ' has-outline' : ''}`}>
      <section className="page-section concept-page">
        <nav className="breadcrumb" aria-label="현재 학습 위치">
          <Link to="/learning" search={defaultLearningSearch}>학습</Link>
          <span>/</span>
          <Link
            to="/learning/$areaSlug"
            params={{ areaSlug: data.area.slug }}
            search={defaultLearningSearch}
            hash={'topic-' + data.topic.id}
          >
            {data.area.name}
          </Link>
          <span>/</span>
          <strong>{data.topic.title}</strong>
        </nav>
        <TopicSessionBar key={conceptId} conceptId={conceptId} />
        <ConceptContent key={conceptId} data={data} conceptId={conceptId} tocProps={tocProps} />
      </section>
      <ConceptArticleToc {...tocProps} />
    </div>
  )
}
