// Isolated mock of the CSForge API for UI review and browser QA.
// Canonical learning content is read from ../content; personal learning state is synthetic and deterministic,
// so screenshots never contain a real learner's notes, answers or history.
//
// Usage: node scripts/ui-mock-api.mjs [--port 8080] [--guest]
// Then run `npm run dev` (Vite proxies /api to http://localhost:8080) and open http://localhost:5173.
import { createServer } from 'node:http'
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { resolve, join } from 'node:path'

const argv = process.argv.slice(2)
const port = Number(argv[argv.indexOf('--port') + 1] || 8080) || 8080
const guest = argv.includes('--guest')
const contentRoot = resolve(import.meta.dirname, '../../content')
const NOW = '2026-12-03T09:00:00Z'
const AREA_ORDER = ['computer-architecture', 'dsa', 'operating-systems', 'network-http', 'database', 'java', 'spring',
  'backend-engineering', 'cache', 'messaging-async', 'infrastructure-cloud', 'performance-observability-operations',
  'distributed-systems', 'system-design', 'security']

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8').replace(/^﻿/, ''))

function frontMatter(source) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  if (!match) return { meta: {}, body: source }
  const meta = {}
  const references = []
  let current = null
  for (const line of match[1].split(/\r?\n/)) {
    const top = line.match(/^([A-Za-z]+):\s*(.*)$/)
    if (top) { meta[top[1]] = top[2].replace(/^"(.*)"$/, '$1'); current = null; continue }
    const item = line.match(/^\s*-\s*url:\s*"?([^"]+)"?$/)
    if (item) { current = { url: item[1] }; references.push(current); continue }
    const field = line.match(/^\s+([A-Za-z]+):\s*"?(.*?)"?$/)
    if (field && current) current[field[1]] = field[2]
  }
  meta.references = references
  return { meta, body: source.slice(match[0].length) }
}

function curriculumArea(slug) {
  const path = join(contentRoot, 'curriculum', `${slug}.yaml`)
  if (!existsSync(path)) return { name: slug, description: null }
  const text = readFileSync(path, 'utf8')
  return {
    name: text.match(/^\s{2}title:\s*"?(.*?)"?\s*$/m)?.[1] ?? slug,
    description: text.match(/^\s{2}baseline:\s*"?(.*?)"?\s*$/m)?.[1] ?? null,
  }
}

// ---- Canonical content with deterministic IDs ----
const areas = []
const topics = []
const concepts = []
const questions = []
for (const slug of AREA_ORDER) {
  const areaDir = join(contentRoot, slug)
  if (!existsSync(join(areaDir, 'topics.json'))) continue
  const area = { id: areas.length + 1, slug, ...curriculumArea(slug), topics: [] }
  areas.push(area)
  for (const topicJson of readJson(join(areaDir, 'topics.json')).sort((a, b) => a.displayOrder - b.displayOrder)) {
    const topic = { id: topics.length + 1, slug: topicJson.slug, contentKey: topicJson.contentKey, title: topicJson.title,
      description: topicJson.description ?? null, area, concepts: [] }
    topics.push(topic)
    area.topics.push(topic)
    const topicDir = join(areaDir, topicJson.slug)
    if (!existsSync(topicDir)) continue
    const conceptFiles = readdirSync(topicDir).filter((name) => name.endsWith('.md'))
    const parsed = conceptFiles.map((name) => frontMatter(readFileSync(join(topicDir, name), 'utf8')))
      .sort((a, b) => Number(a.meta.displayOrder ?? 0) - Number(b.meta.displayOrder ?? 0))
    for (const { meta, body } of parsed) {
      const concept = { id: concepts.length + 1, contentKey: meta.contentKey, slug: meta.slug, title: meta.title,
        summary: meta.summary ?? null, level: Number(meta.level ?? 1), contentMarkdown: body, references: meta.references, topic, area }
      concepts.push(concept)
      topic.concepts.push(concept)
    }
    if (existsSync(join(topicDir, 'questions.json'))) {
      for (const question of readJson(join(topicDir, 'questions.json'))) questions.push({ ...question, id: questions.length + 1 })
    }
  }
}
const conceptByKey = new Map(concepts.map((concept) => [concept.contentKey, concept]))

// ---- Synthetic personal state ----
const statusOf = (concept) => {
  if (concept.area.slug !== 'operating-systems' && concept.area.slug !== 'java') return 'UNSEEN'
  return ['COMPLETED', 'LEARNING', 'LEARNING', 'UNSEEN', 'REVIEW_NEEDED', 'UNSEEN'][concept.id % 6]
}
const levelProgress = (list, level) => ({ total: list.filter((c) => c.level === level).length,
  completed: list.filter((c) => c.level === level && statusOf(c) === 'COMPLETED').length })
const page = (items, pageIndex = 0, size = 20) => {
  const slice = items.slice(pageIndex * size, pageIndex * size + size)
  const totalPages = Math.max(1, Math.ceil(items.length / size))
  return { items: slice, page: { page: pageIndex, size, totalElements: items.length, totalPages, hasNext: pageIndex + 1 < totalPages, hasPrevious: pageIndex > 0 } }
}
const quizConcept = (concept) => ({ id: concept.id, slug: concept.slug, title: concept.title, areaSlug: concept.area.slug, areaName: concept.area.name, level: concept.level })
const questionConcepts = (question) => question.conceptKeys.map((key) => conceptByKey.get(key)).filter(Boolean)

const areaSummary = (area) => {
  const list = area.topics.flatMap((topic) => topic.concepts)
  const areaQuestions = questions.filter((q) => q.conceptKeys.some((key) => conceptByKey.get(key)?.area === area))
  return { id: area.id, slug: area.slug, name: area.name, description: area.description, topicCount: area.topics.length,
    publishedConceptCount: list.length, completedConceptCount: list.filter((c) => statusOf(c) === 'COMPLETED').length,
    startedConceptCount: list.filter((c) => statusOf(c) !== 'UNSEEN').length, bookmarkedConceptCount: 0,
    level1: levelProgress(list, 1), level2: levelProgress(list, 2), level3: levelProgress(list, 3),
    publishedQuestionCount: areaQuestions.length, finalizedAttemptCount: area.slug === 'operating-systems' ? 12 : 0,
    correctAttemptCount: area.slug === 'operating-systems' ? 7 : 0, accuracyPercent: area.slug === 'operating-systems' ? 58.3 : 0 }
}
const topicSummary = (topic) => ({ id: topic.id, slug: topic.slug, title: topic.title, description: topic.description,
  publishedConceptCount: topic.concepts.length, completedConceptCount: topic.concepts.filter((c) => statusOf(c) === 'COMPLETED').length,
  bookmarkedConceptCount: 0, level1Count: topic.concepts.filter((c) => c.level === 1).length,
  level2Count: topic.concepts.filter((c) => c.level === 2).length, level3Count: topic.concepts.filter((c) => c.level === 3).length,
  unseenCount: topic.concepts.filter((c) => statusOf(c) === 'UNSEEN').length, learningCount: topic.concepts.filter((c) => statusOf(c) === 'LEARNING').length,
  reviewNeededCount: topic.concepts.filter((c) => statusOf(c) === 'REVIEW_NEEDED').length })
const conceptItem = (concept) => ({ id: concept.id, areaSlug: concept.area.slug, areaName: concept.area.name, topicId: concept.topic.id,
  topicSlug: concept.topic.slug, topicTitle: concept.topic.title, title: concept.title, summary: concept.summary, level: concept.level,
  contentStatus: 'PUBLISHED', learningStatus: statusOf(concept), bookmarked: false, lastViewedAt: statusOf(concept) === 'UNSEEN' ? null : NOW })
const navigation = (concept) => concept && { id: concept.id, title: concept.title, level: concept.level }
const conceptDetail = (concept, publicView = false) => {
  const index = concept.topic.concepts.indexOf(concept)
  const detail = { id: concept.id, contentKey: concept.contentKey, slug: concept.slug, title: concept.title, summary: concept.summary,
    contentMarkdown: concept.contentMarkdown, level: concept.level, area: { id: concept.area.id, slug: concept.area.slug, name: concept.area.name },
    topic: { id: concept.topic.id, slug: concept.topic.slug, title: concept.topic.title },
    references: concept.references.map((reference, order) => ({ id: concept.id * 100 + order, url: reference.url, title: reference.title ?? reference.url,
      type: reference.referenceType ?? 'OFFICIAL', language: reference.language ?? null, depth: reference.depth ?? null,
      recommendation: reference.recommendation ?? null, displayOrder: order + 1, relationNote: null })),
    previous: navigation(concept.topic.concepts[index - 1]) ?? null, next: navigation(concept.topic.concepts[index + 1]) ?? null,
    relatedConcepts: concept.topic.concepts.filter((c) => c !== concept).map(navigation) }
  if (publicView) return detail
  return { ...detail, contentStatus: 'PUBLISHED', personalNote: null,
    progress: { learningStatus: statusOf(concept), bookmarked: false, firstViewedAt: NOW, lastViewedAt: NOW, completedAt: null } }
}

// ---- Quiz fixtures: one in progress (41) and one finished with a realistic mix (34) ----
const osQuestions = questions.filter((q) => q.conceptKeys[0]?.startsWith('operating-systems.core.scheduling'))
  .concat(questions.filter((q) => q.conceptKeys[0]?.startsWith('network-http.core.http-methods'))).slice(0, 10)
const quizQuestion = (question, position, answer = null) => ({ questionId: question.id, position, promptMarkdown: question.promptMarkdown,
  questionType: question.questionType, difficulty: question.difficulty, concepts: questionConcepts(question).map(quizConcept),
  choices: (question.choices ?? []).map((choice) => ({ choiceKey: choice.key, contentMarkdown: choice.content })), answer })
const outcomes = ['correct', 'wrong', 'unanswered', 'pending', 'unanswered', 'unanswered', 'correct', 'unanswered', 'unanswered', 'unanswered']
const resultQuestion = (question, position) => {
  const outcome = outcomes[position] ?? 'unanswered'
  const mc = question.questionType === 'MULTIPLE_CHOICE'
  const wrongKey = (question.choices ?? []).find((choice) => choice.key !== question.correctChoiceKey)?.key ?? null
  const answered = outcome !== 'unanswered'
  const pending = outcome === 'pending' && !mc
  return { questionId: question.id, position, promptMarkdown: question.promptMarkdown, questionType: question.questionType,
    difficulty: question.difficulty, concepts: questionConcepts(question).map(quizConcept),
    choices: (question.choices ?? []).map((choice) => ({ choiceKey: choice.key, contentMarkdown: choice.content, rationaleMarkdown: choice.rationaleMarkdown ?? null })),
    selectedChoiceKey: answered && mc ? (outcome === 'correct' ? question.correctChoiceKey : wrongKey) : null,
    answerText: answered && !mc ? '라운드 로빈은 시간 할당량마다 실행 순서를 돌려 응답성을 높인다.' : null,
    reviewNeeded: false, wrongNoteAvailable: outcome === 'wrong', reviewScheduleStatus: outcome === 'wrong' ? 'SCHEDULED' : null,
    gradingStatus: !answered ? 'UNANSWERED' : pending ? 'SELF_CHECK_REQUIRED' : 'GRADED',
    correct: !answered ? false : pending ? null : outcome === 'correct' || (outcome === 'pending' && mc),
    correctChoiceKey: question.correctChoiceKey ?? null, acceptedAnswers: question.acceptedAnswers ?? [], modelAnswer: question.modelAnswer ?? null,
    rubric: (question.rubric ?? []).map((item) => ({ key: item.key, pointMarkdown: item.point, required: item.required !== false })),
    explanationMarkdown: question.explanationMarkdown ?? null, answeredAt: answered ? NOW : null, gradedAt: answered && !pending ? NOW : null }
}
const quizResult = () => {
  const items = osQuestions.map(resultQuestion)
  const count = (predicate) => items.filter(predicate).length
  const correct = count((q) => q.correct === true)
  const wrong = count((q) => q.correct === false && q.gradingStatus === 'GRADED')
  const unanswered = count((q) => q.gradingStatus === 'UNANSWERED')
  const selfCheckPending = count((q) => q.gradingStatus === 'SELF_CHECK_REQUIRED')
  const breakdown = [...new Map(items.map((q) => {
    const concept = conceptByKey.get(osQuestions[q.position].conceptKeys[0])
    return [concept.topic.id, concept]
  })).values()].map((concept) => {
    const inTopic = items.filter((q) => conceptByKey.get(osQuestions[q.position].conceptKeys[0]).topic === concept.topic)
    return { areaSlug: concept.area.slug, areaName: concept.area.name, topicSlug: concept.topic.slug, topicTitle: concept.topic.title,
      total: inTopic.length, correct: inTopic.filter((q) => q.correct === true).length,
      wrong: inTopic.filter((q) => q.correct === false && q.gradingStatus === 'GRADED').length,
      unanswered: inTopic.filter((q) => q.gradingStatus === 'UNANSWERED').length,
      selfCheckPending: inTopic.filter((q) => q.gradingStatus === 'SELF_CHECK_REQUIRED').length }
  })
  return { quizId: 34, status: selfCheckPending ? 'SUBMITTED' : 'COMPLETED', source: 'STANDARD', total: items.length, correct, wrong, unanswered,
    selfCheckPending, accuracy: correct + wrong ? correct / (correct + wrong) : null, breakdown, questions: items }
}
const quizSession = () => ({ quizId: 41, status: 'IN_PROGRESS', source: 'STANDARD', startedAt: NOW, submittedAt: null, completedAt: null,
  expiresAt: null, expired: false, lastPosition: 1, answeredCount: 1,
  questions: osQuestions.map((q, i) => quizQuestion(q, i, i === 0 ? { selectedChoiceKey: q.choices?.[0]?.key ?? null,
    answerText: q.choices ? null : '초안', reviewNeeded: false, answeredAt: NOW } : null)) })

const wrongQuestions = questions.filter((q) => q.conceptKeys[0]?.startsWith('operating-systems') || q.conceptKeys[0]?.startsWith('java')).slice(0, 32)
const due = (index) => new Date(Date.parse(NOW) - (index + 1) * 86400000 * 3).toISOString()
const wrongNoteItem = (question, index) => ({ questionId: question.id, promptMarkdown: question.promptMarkdown, questionType: question.questionType,
  difficulty: question.difficulty, concepts: questionConcepts(question).map(quizConcept), wrongCount: 1 + (index % 3), lastWrongAt: due(index + 1),
  status: index % 7 === 6 ? 'MASTERED' : 'ACTIVE', aiAnalysisStatus: 'NOT_REQUESTED', reviewStatus: 'SCHEDULED', reviewStage: 1 + (index % 4), dueAt: due(index) })

// ---- Router ----
const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(body === undefined ? '' : JSON.stringify(body))
}
const routes = []
const on = (method, pattern, handler) => routes.push({ method, pattern, handler })
const findConcept = (id) => concepts.find((concept) => concept.id === Number(id))
const findQuestion = (id) => questions.find((question) => question.id === Number(id))
const filterConcepts = (query) => concepts.filter((concept) =>
  (!query.get('area') || concept.area.slug === query.get('area')) && (!query.get('topic') || concept.topic.id === Number(query.get('topic')))
  && (!query.get('level') || concept.level === Number(query.get('level')))
  && (!query.get('learningStatus') || statusOf(concept) === query.get('learningStatus'))
  && (!query.get('q') || concept.title.includes(query.get('q'))))

on('GET', /^\/api\/auth\/session$/, () => guest ? { authenticated: false, mode: 'CLOUD', email: null } : { authenticated: true, mode: 'CLOUD', email: 'learner@example.com' })
on('POST', /^\/api\/auth\/logout$/, () => undefined)
on('GET', /^\/api\/(public\/)?learning-areas$/, ([, pub]) => pub ? areas.map((a) => { const s = areaSummary(a); return { id: s.id, slug: s.slug, name: s.name, description: s.description, topicCount: s.topicCount, publishedConceptCount: s.publishedConceptCount } }) : areas.map(areaSummary))
on('GET', /^\/api\/(public\/)?learning-areas\/([^/]+)$/, ([, pub, slug]) => {
  const area = areas.find((a) => a.slug === decodeURIComponent(slug))
  if (!area) return [404, { message: '학습 영역을 찾을 수 없습니다.' }]
  const topicList = area.topics.map(topicSummary)
  return { id: area.id, slug: area.slug, name: area.name, description: area.description,
    topics: pub ? topicList.map(({ id, slug: s, title, description, publishedConceptCount, level1Count, level2Count, level3Count }) => ({ id, slug: s, title, description, publishedConceptCount, level1Count, level2Count, level3Count })) : topicList }
})
on('GET', /^\/api\/learning-areas\/([^/]+)\/outline$/, ([, slug], query) => {
  const list = concepts.filter((c) => c.area.slug === decodeURIComponent(slug)).map((c) => ({ id: c.id, topicId: c.topic.id, title: c.title, summary: c.summary, level: c.level, learningStatus: statusOf(c) }))
  return page(list, Number(query.get('page') ?? 0), Number(query.get('size') ?? 200))
})
on('GET', /^\/api\/learning-areas\/([^/]+)\/understanding$/, (_m, query) => page([], Number(query.get('page') ?? 0), Number(query.get('size') ?? 100)))
on('GET', /^\/api\/concepts$/, (_m, query) => page(filterConcepts(query).map(conceptItem), Number(query.get('page') ?? 0), Number(query.get('size') ?? 20)))
on('GET', /^\/api\/public\/concepts$/, (_m, query) => {
  const result = page(filterConcepts(query).map(conceptItem), Number(query.get('page') ?? 0), Number(query.get('size') ?? 20))
  return { ...result, items: result.items.map(({ learningStatus, bookmarked, lastViewedAt, contentStatus, ...rest }) => rest) }
})
on('GET', /^\/api\/concepts\/published-ids$/, (_m, query) => query.getAll('ids').flatMap((v) => v.split(',')).map(Number).filter((id) => findConcept(id)))
on('GET', /^\/api\/(public\/)?concepts\/(\d+)$/, ([, pub, id]) => findConcept(id) ? conceptDetail(findConcept(id), Boolean(pub)) : [404, { message: '개념을 찾을 수 없습니다.' }])
on('GET', /^\/api\/concepts\/(\d+)\/understanding$/, ([, id]) => ({ conceptId: Number(id), learningStatus: statusOf(findConcept(id) ?? concepts[0]),
  evidence: { uniqueQuestions: 2, finalizedAttempts: 3, correctQuestions: 1, pendingSelfCheckCount: 0 }, recentAccuracyPercent: 50, assessmentStatus: 'NOT_ENOUGH_EVIDENCE', lastAssessedAt: NOW }))
on('POST', /^\/api\/concepts\/(\d+)\/view$/, ([, id]) => ({ learningStatus: statusOf(findConcept(id) ?? concepts[0]), bookmarked: false, firstViewedAt: NOW, lastViewedAt: NOW, completedAt: null }))
on('GET', /^\/api\/concepts\/(\d+)\/bookmark-category$/, () => ({ categoryId: null }))
on('GET', /^\/api\/bookmark-categories$/, () => [{ id: 1, name: '다시 읽기', displayOrder: 1, bookmarkCount: 0 }, { id: 2, name: '어려운 개념', displayOrder: 2, bookmarkCount: 0 }, { id: 3, name: '면접 대비', displayOrder: 3, bookmarkCount: 0 }])
on('GET', /^\/api\/dashboard$/, () => ({ asOf: NOW, studyDate: '2026-12-03', zoneId: 'Asia/Seoul',
  today: { solvedCount: 0, correctCount: 0, wrongCount: 0, accuracyPercent: 0, reviewDueCount: 32 }, currentStreak: 0,
  heatmap: Array.from({ length: 84 }, (_v, i) => ({ date: new Date(Date.parse('2026-09-10') + i * 86400000).toISOString().slice(0, 10), conceptsViewed: i % 5, questionsSolved: i % 3, activityCount: (i % 5) + (i % 3) })),
  areaProgress: areas.filter((a) => ['operating-systems', 'java', 'computer-architecture', 'network-http'].includes(a.slug)).map((a) => {
    const s = areaSummary(a)
    return { areaSlug: a.slug, areaName: a.name, completedConceptCount: s.completedConceptCount, startedConceptCount: s.startedConceptCount,
      publishedConceptCount: s.publishedConceptCount, completionPercent: Math.round((s.completedConceptCount / s.publishedConceptCount) * 100),
      levels: [1, 2, 3].map((level) => { const p = s[`level${level}`]; return { level, completed: p.completed, total: p.total, completionPercent: p.total ? Math.round((p.completed / p.total) * 100) : 0 } }) }
  }),
  weakTopics: [],
  recentQuizzes: [34, 33, 30].map((quizId, i) => ({ quizId, source: 'STANDARD', status: 'COMPLETED', startedAt: due(i), submittedAt: due(i), completedAt: due(i),
    scopeLabel: ['운영체제 · 문맥 전환과 스케줄링', '운영체제 외 1개 영역', null][i],
    totalCount: [10, 7, 1][i], finalizedCount: [9, 7, 1][i], correctCount: [2, 2, 1][i], wrongCount: [1, 5, 0][i], unansweredCount: [6, 0, 0][i], pendingSelfCheckCount: [1, 0, 0][i], accuracyPercent: [66.7, 28.6, 100][i] })),
  activeQuiz: { quizId: 41, questionCount: 10, answeredCount: 1, lastPosition: 1, startedAt: NOW, expiresAt: null } }))
on('GET', /^\/api\/learning-insights$/, (_m, query) => {
  const period = { from: '2026-11-27', through: '2026-12-03', finalizedAttempts: 6, correctAttempts: 3, wrongAttempts: 3, uniqueQuestions: 6, pendingSelfCheck: 1, viewedConcepts: 9, accuracyPercent: 50 }
  return { asOf: NOW, studyDate: '2026-12-03', zoneId: 'Asia/Seoul', range: query.get('range') ?? '7d', area: query.get('area'), current: period,
    previous: { ...period, from: '2026-11-20', through: '2026-11-26', finalizedAttempts: 2, correctAttempts: 1, wrongAttempts: 1, uniqueQuestions: 2 },
    comparable: false, comparisonReason: '각 기간에 서로 다른 확정 문제 3개 이상이 필요하므로 추세를 판단하기 어렵습니다.', overdueCount: 32, dueNowCount: 0, weakConcepts: [] }
})
on('GET', /^\/api\/quizzes\/active$/, () => ({ quizId: 41, questionCount: 10, answeredCount: 1, lastPosition: 1, startedAt: NOW, expiresAt: null }))
on('GET', /^\/api\/quizzes\/availability$/, () => ({ availableCount: questions.length }))
on('GET', /^\/api\/quizzes\/41$/, () => quizSession())
on('GET', /^\/api\/quizzes\/34\/result$/, () => quizResult())
on('GET', /^\/api\/quizzes\/(\d+)\/result$/, () => quizResult())
on('PUT', /^\/api\/quizzes\/41\/(position|questions\/\d+\/answer)$/, () => ({}))
on('GET', /^\/api\/wrong-notes$/, (_m, query) => page(wrongQuestions.map(wrongNoteItem), Number(query.get('page') ?? 0), Number(query.get('size') ?? 20)))
on('GET', /^\/api\/wrong-notes\/(\d+)$/, ([, id]) => {
  const question = findQuestion(id) ?? wrongQuestions[0]
  const index = Math.max(0, wrongQuestions.indexOf(question))
  const item = wrongNoteItem(question, index)
  const correct = (question.choices ?? []).find((c) => c.key === question.correctChoiceKey)
  const wrong = (question.choices ?? []).find((c) => c.key !== question.correctChoiceKey)
  return { question: { id: question.id, promptMarkdown: question.promptMarkdown, questionType: question.questionType, difficulty: question.difficulty,
      explanationMarkdown: question.explanationMarkdown ?? null, choices: (question.choices ?? []).map((c) => ({ choiceKey: c.key, contentMarkdown: c.content, rationaleMarkdown: c.rationaleMarkdown ?? null })) },
    concepts: item.concepts,
    latestWrongAttempt: { attemptId: 900 + index, quizId: 33, source: 'STANDARD', selectedChoiceKey: wrong?.key ?? null, selectedChoiceContentMarkdown: wrong?.content ?? null,
      answerText: question.choices ? null : '핵심 조건을 빠뜨린 답', gradingStatus: 'GRADED', correct: false, reviewNeeded: false, answeredAt: item.lastWrongAt, gradedAt: item.lastWrongAt },
    answer: { correctChoiceKey: question.correctChoiceKey ?? null, correctChoiceContentMarkdown: correct?.content ?? null, acceptedAnswers: question.acceptedAnswers ?? [], modelAnswer: question.modelAnswer ?? null,
      rubric: (question.rubric ?? []).map((item) => ({ key: item.key, pointMarkdown: item.point, required: item.required !== false })) },
    state: { status: item.status, wrongCount: item.wrongCount, firstWrongAt: item.lastWrongAt, lastWrongAt: item.lastWrongAt, causeNote: null, reviewStatus: item.reviewStatus, reviewStage: item.reviewStage, dueAt: item.dueAt } }
})
on('GET', /^\/api\/wrong-notes\/(\d+)\/attempts$/, () => ({ items: [], nextCursor: null }))
on('GET', /^\/api\/wrong-notes\/(\d+)\/ai-analysis$/, ([, id]) => ({ questionId: Number(id), attemptId: null, status: 'PROVIDER_NOT_CONFIGURED', available: false, providerConfigured: false, retryable: false, result: null, requestedAt: null, startedAt: null, completedAt: null }))
on('GET', /^\/api\/reviews\/summary$/, () => ({ overdue: 32, dueNow: 0, next24Hours: 0, next7Days: 0, mastered: 0 }))
on('GET', /^\/api\/reviews$/, (_m, query) => page(wrongQuestions.map((q, i) => ({ questionId: q.id, promptMarkdown: q.promptMarkdown, questionType: q.questionType, difficulty: q.difficulty,
  concepts: questionConcepts(q).map(quizConcept), status: 'SCHEDULED', stage: 1, dueAt: due(i), lastReviewedAt: null, wrongNoteAvailable: true })), Number(query.get('page') ?? 0), Number(query.get('size') ?? 20)))
on('GET', /^\/api\/(public\/)?search\/status$/, () => ({ state: 'READY', searchableDocuments: concepts.length + questions.length }))
on('GET', /^\/api\/(public\/)?search\/filter-options$/, () => areas.map((a) => ({ areaSlug: a.slug, areaName: a.name, topics: a.topics.map((t) => ({ contentKey: t.contentKey, title: t.title })) })))
on('GET', /^\/api\/(public\/)?search\/suggestions$/, (_m, query) => concepts.filter((c) => c.title.includes(query.get('q') ?? '')).slice(0, 8)
  .map((c) => ({ documentType: 'CONCEPT', sourceId: c.id, title: c.title, conceptId: c.id, questionId: null, referenceUrl: null })))
on('GET', /^\/api\/(public\/)?search$/, (_m, query) => {
  const q = query.get('q') ?? ''
  const mark = (text) => q ? text.split(q).join(`[[H]]${q}[[/H]]`) : text
  const hits = [
    ...concepts.filter((c) => c.title.includes(q) || (c.summary ?? '').includes(q)).map((c) => ({ documentType: 'CONCEPT', sourceId: c.id, title: c.title, highlightedTitle: mark(c.title),
      snippet: mark(c.summary ?? ''), areaSlugs: [c.area.slug], areaNames: [c.area.name], topicContentKeys: [c.topic.contentKey], topicTitles: [c.topic.title], levels: [c.level], updatedAt: NOW, conceptId: c.id, questionId: null, referenceUrl: null })),
    ...questions.filter((x) => x.promptMarkdown.includes(q)).map((x) => { const c = questionConcepts(x)[0]; return { documentType: 'QUESTION', sourceId: x.id, title: x.promptMarkdown.slice(0, 120),
      highlightedTitle: mark(x.promptMarkdown.slice(0, 120)), snippet: mark((x.explanationMarkdown ?? '').slice(0, 200)), areaSlugs: c ? [c.area.slug] : [], areaNames: c ? [c.area.name] : [],
      topicContentKeys: c ? [c.topic.contentKey] : [], topicTitles: c ? [c.topic.title] : [], levels: c ? [c.level] : [], updatedAt: NOW, conceptId: c?.id ?? null, questionId: x.id, referenceUrl: null } }),
  ]
  const size = Number(query.get('size') ?? 20)
  const pageIndex = Number(query.get('page') ?? 0)
  return { query: q, page: pageIndex, size, totalHits: hits.length, totalPages: Math.max(1, Math.ceil(hits.length / size)), tookMillis: 4, items: hits.slice(pageIndex * size, pageIndex * size + size) }
})
on('GET', /^\/api\/canonical-bootstrap\/status$/, () => ({ state: 'READY', sourceFileCount: 1, totalBatches: 1, readyBatches: 1, totalItems: concepts.length,
  canonicalItems: { topics: topics.length, concepts: concepts.length, questions: questions.length },
  currentCounts: { learningAreas: areas.length, topics: topics.length, concepts: concepts.length, questions: questions.length, references: 0 } }))

createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const route = routes.find((candidate) => candidate.method === req.method && candidate.pattern.test(url.pathname))
  if (!route) return json(res, req.method === 'GET' ? 404 : 204, req.method === 'GET' ? { message: `mock: ${url.pathname} 없음` } : undefined)
  const result = route.handler(url.pathname.match(route.pattern), url.searchParams)
  if (Array.isArray(result) && typeof result[0] === 'number') return json(res, result[0], result[1])
  return json(res, 200, result)
}).listen(port, () => console.log(`CSForge mock API on :${port} (${guest ? 'guest' : 'owner'}) — ${areas.length} areas, ${concepts.length} concepts, ${questions.length} questions`))
