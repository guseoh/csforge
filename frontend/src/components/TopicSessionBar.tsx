import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { endTopicSession, topicSessionPosition } from '../lib/topic-session'

/** 주제 학습 세션 중인 개념 화면에서 현재 순서와 다음 단계를 한 줄로 보여 준다. */
export function TopicSessionBar({ conceptId }: { conceptId: number }) {
  const [position, setPosition] = useState(() => topicSessionPosition(conceptId))
  if (!position) return null
  const { session, index, next } = position
  const sessionLink = { to: '/learning/$areaSlug/topics/$topicId/focus' as const, params: { areaSlug: session.areaSlug, topicId: String(session.topicId) } }

  return (
    <nav className="topic-session-bar" aria-label="주제 학습 세션">
      <Link className="topic-session-title" {...sessionLink}>주제 학습 세션 · {session.topicTitle}</Link>
      <span className="topic-session-step" aria-label={`${session.concepts.length}개 중 ${index + 1}번째 개념`}>{index + 1}/{session.concepts.length}</span>
      {next
        ? <Link className="topic-session-next" to="/concepts/$conceptId" params={{ conceptId: String(next.id) }}>다음: {next.title} →</Link>
        : <Link className="topic-session-next" {...sessionLink} hash="topic-focus-quiz">세션 마무리: 문제로 확인 →</Link>}
      <button className="text-button topic-session-end" type="button" onClick={() => { endTopicSession(); setPosition(null) }}>세션 끝내기</button>
    </nav>
  )
}
