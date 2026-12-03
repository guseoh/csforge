/**
 * A topic study session is a reading order for one browser tab: the concepts of a topic in curriculum order.
 * Progress itself stays in ConceptProgress on the server; this only remembers which sequence the learner chose,
 * so the concept page can show "3/9" and the next step without a new server record.
 */
const TOPIC_SESSION_KEY = 'csforge.topic-session.v1'

export type TopicSession = {
  areaSlug: string
  topicId: number
  topicTitle: string
  concepts: { id: number; title: string }[]
}

export type TopicSessionPosition = {
  session: TopicSession
  index: number
  previous: { id: number; title: string } | null
  next: { id: number; title: string } | null
}

export function startTopicSession(session: TopicSession) {
  try {
    sessionStorage.setItem(TOPIC_SESSION_KEY, JSON.stringify(session))
  } catch {
    // Without storage the concept page simply shows no session bar.
  }
}

export function endTopicSession() {
  try {
    sessionStorage.removeItem(TOPIC_SESSION_KEY)
  } catch {
    // Nothing to clear.
  }
}

export function topicSessionPosition(conceptId: number): TopicSessionPosition | null {
  let session: TopicSession
  try {
    const raw = sessionStorage.getItem(TOPIC_SESSION_KEY)
    if (!raw) return null
    session = JSON.parse(raw) as TopicSession
  } catch {
    return null
  }
  if (!Array.isArray(session?.concepts)) return null
  const index = session.concepts.findIndex((concept) => concept.id === conceptId)
  if (index < 0) return null
  return {
    session,
    index,
    previous: session.concepts[index - 1] ?? null,
    next: session.concepts[index + 1] ?? null,
  }
}
