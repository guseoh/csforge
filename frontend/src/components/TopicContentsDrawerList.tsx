import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { getConcepts, type ConceptDetail } from '../lib/learning-api'
import { defaultLearningSearch } from '../lib/learning-search'
import { StatusIcon } from './StatusIcon'

/** 개념 화면의 주제 목차 서랍 내용: 같은 주제의 개념을 커리큘럼 순서와 학습 상태로 보여 준다. */
export function TopicContentsDrawerList({ concept }: { concept: ConceptDetail }) {
  const topicConceptsQuery = useQuery({
    queryKey: ['learning-outline', 'topic', concept.topic.id],
    queryFn: () => getConcepts({ area: concept.area.slug, topic: concept.topic.id, page: 0, size: 100, sort: 'curriculum' }),
  })

  return (
    <nav className="topic-contents" aria-label={`${concept.topic.title} 개념`}>
      <p className="topic-contents-topic">{concept.area.name} · {concept.topic.title}</p>
      {topicConceptsQuery.isPending ? (
        <p className="helper-text" role="status">개념 목록 불러오는 중…</p>
      ) : topicConceptsQuery.isError ? (
        <div className="rail-inline-error" role="alert">
          <span>개념 목록을 불러오지 못했습니다.</span>
          <button className="text-button" type="button" onClick={() => void topicConceptsQuery.refetch()}>다시 시도</button>
        </div>
      ) : (
        <ol className="topic-contents-list">
          {topicConceptsQuery.data.items.map((item, index) => (
            <li key={item.id}>
              <Link className={`topic-contents-item${item.id === concept.id ? ' active' : ''}`} to="/concepts/$conceptId"
                params={{ conceptId: String(item.id) }} aria-current={item.id === concept.id ? 'page' : undefined}
                data-autofocus={item.id === concept.id ? true : undefined}>
                <StatusIcon status={item.learningStatus} />
                <span className="topic-contents-index">{String(index + 1).padStart(2, '0')}</span>
                <span className="topic-contents-title">{item.title}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
      <Link className="text-button topic-contents-map" to="/learning/$areaSlug" params={{ areaSlug: concept.area.slug }}
        search={defaultLearningSearch} hash={`topic-${concept.topic.id}`}>
        {concept.area.name} 전체 커리큘럼 →
      </Link>
    </nav>
  )
}
