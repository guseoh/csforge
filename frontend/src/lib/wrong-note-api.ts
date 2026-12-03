import { request } from './http'
import type {
  AttemptGradingStatus,
  QuestionDifficulty,
  QuestionType,
  QuizConcept,
  QuizCreated,
  QuizRubricItem,
} from './quiz-api'

export type WrongNoteStatus = 'ACTIVE' | 'MASTERED'
export type ReviewScheduleStatus = 'SCHEDULED' | 'MASTERED'
export type WrongReasonCategory = 'CONCEPT_GAP' | 'TERM_CONFUSION' | 'MISSED_CONDITION' | 'MISTAKE'

export const WRONG_REASON_OPTIONS: readonly { value: WrongReasonCategory; label: string; hint: string }[] = [
  { value: 'CONCEPT_GAP', label: '개념 모름', hint: '핵심 원리·개념을 다시 읽어야 함' },
  { value: 'TERM_CONFUSION', label: '용어 혼동', hint: '비슷한 개념·용어를 서로 헷갈림' },
  { value: 'MISSED_CONDITION', label: '조건 놓침', hint: '문제의 제약 조건·예외를 놓침' },
  { value: 'MISTAKE', label: '단순 실수', hint: '알고 있었으나 읽기·계산 실수' },
]

export function formatWrongReason(reason: WrongReasonCategory | null | undefined): string | null {
  if (!reason) return null
  return WRONG_REASON_OPTIONS.find((item) => item.value === reason)?.label ?? null
}

export interface WrongNoteListItem {
  questionId: number
  promptMarkdown: string
  questionType: QuestionType
  difficulty: QuestionDifficulty
  concepts: QuizConcept[]
  wrongCount: number
  lastWrongAt: string
  status: WrongNoteStatus
  reasonCategory?: WrongReasonCategory | null
  aiAnalysisStatus: Exclude<WrongAnswerAnalysisStatus, 'PROVIDER_NOT_CONFIGURED'>
  reviewStatus: ReviewScheduleStatus | null
  reviewStage: number | null
  dueAt: string | null
}

export interface WrongNotePage {
  items: WrongNoteListItem[]
  page: { page: number; size: number; totalElements: number; totalPages: number; hasNext: boolean; hasPrevious: boolean }
}

export interface WrongNoteDetail {
  question: {
    id: number
    promptMarkdown: string
    questionType: QuestionType
    difficulty: QuestionDifficulty
    explanationMarkdown: string | null
    choices: WrongNoteChoice[]
  }
  concepts: QuizConcept[]
  latestWrongAttempt: {
    attemptId: number
    quizId: number
    source: string
    selectedChoiceKey: string | null
    selectedChoiceContentMarkdown: string | null
    answerText: string | null
    gradingStatus: AttemptGradingStatus
    correct: boolean | null
    reviewNeeded: boolean
    answeredAt: string | null
    gradedAt: string | null
  } | null
  answer: {
    correctChoiceKey: string | null
    correctChoiceContentMarkdown: string | null
    acceptedAnswers: string[]
    modelAnswer: string | null
    rubric?: QuizRubricItem[]
  }
  state: {
    status: WrongNoteStatus
    wrongCount: number
    firstWrongAt: string
    lastWrongAt: string
    causeNote: string | null
    reasonCategory?: WrongReasonCategory | null
    reviewStatus: ReviewScheduleStatus | null
    reviewStage: number | null
    dueAt: string | null
  }
}

export interface WrongNoteAttempt {
  attemptId: number
  quizId: number
  source: string
  selectedChoiceKey: string | null
  answerText: string | null
  gradingStatus: AttemptGradingStatus
  correct: boolean | null
  reviewNeeded: boolean
  answeredAt: string | null
  gradedAt: string | null
  updatedAt: string
}

export interface WrongNoteAttemptPage {
  items: WrongNoteAttempt[]
  nextCursor: string | null
}

export type WrongAnswerAnalysisStatus =
  | 'NOT_REQUESTED'
  | 'PENDING'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED'
  | 'PROVIDER_NOT_CONFIGURED'

export interface WrongAnswerAnalysisRelatedConcept extends QuizConcept {
  contentKey: string
}

export interface WrongAnswerAnalysisResult {
  whyWrong: string
  missedConcepts: string[]
  correctUnderstanding: string
  relatedConceptKeys: string[]
  relatedConcepts: WrongAnswerAnalysisRelatedConcept[]
  followUpQuestions: string[]
}

export interface WrongAnswerAnalysis {
  questionId: number
  attemptId: number | null
  status: WrongAnswerAnalysisStatus
  available: boolean
  providerConfigured: boolean
  retryable: boolean
  result: WrongAnswerAnalysisResult | null
  requestedAt: string | null
  startedAt: string | null
  completedAt: string | null
  failedAt: string | null
  errorCode: string | null
  errorMessage: string | null
}

export function getWrongNotes(filters: {
  area?: string
  topic?: number
  level?: number
  difficulty?: QuestionDifficulty
  status?: WrongNoteStatus
  reason?: WrongReasonCategory
  review?: string
  analysis?: Exclude<WrongAnswerAnalysisStatus, 'PROVIDER_NOT_CONFIGURED'>
  sort?: string
  page: number
  size: number
}): Promise<WrongNotePage> {
  const params = new URLSearchParams({
    page: String(filters.page),
    size: String(filters.size),
    review: filters.review ?? 'ALL',
    analysis: filters.analysis ?? 'ALL',
    sort: filters.sort ?? 'RECENT',
  })
  if (filters.area) params.set('area', filters.area)
  if (filters.topic) params.set('topic', String(filters.topic))
  if (filters.level) params.set('level', String(filters.level))
  if (filters.difficulty) params.set('difficulty', filters.difficulty)
  if (filters.status) params.set('status', filters.status)
  if (filters.reason) params.set('reason', filters.reason)
  return request<WrongNotePage>(`/api/wrong-notes?${params.toString()}`)
}

export function getWrongNote(questionId: number): Promise<WrongNoteDetail> {
  return request(`/api/wrong-notes/${questionId}`)
}

export function getWrongNoteAttempts(questionId: number, cursor?: string): Promise<WrongNoteAttemptPage> {
  const params = new URLSearchParams({ size: '20' })
  if (cursor) params.set('cursor', cursor)
  return request(`/api/wrong-notes/${questionId}/attempts?${params.toString()}`)
}

export function saveWrongNote(questionId: number, content: string, options?: { keepalive?: boolean }): Promise<{ content: string; updatedAt: string }> {
  return request(`/api/wrong-notes/${questionId}/note`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
    keepalive: options?.keepalive,
  })
}

export function saveWrongNoteReason(questionId: number, reasonCategory: WrongReasonCategory | null): Promise<{ reasonCategory: WrongReasonCategory | null; updatedAt: string }> {
  return request(`/api/wrong-notes/${questionId}/reason`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reasonCategory }),
  })
}

export interface WrongNoteChoice {
  choiceKey: string
  contentMarkdown: string
  rationaleMarkdown: string | null
}

export function retryWrongNote(questionId: number, requestId: string): Promise<QuizCreated> {
  return request(`/api/wrong-notes/${questionId}/retry`, {
    method: 'POST',
    headers: { 'Idempotency-Key': requestId },
  })
}

export function getWrongNoteAiAnalysis(questionId: number): Promise<WrongAnswerAnalysis> {
  return request(`/api/wrong-notes/${questionId}/ai-analysis`)
}

export function requestWrongNoteAiAnalysis(questionId: number): Promise<WrongAnswerAnalysis> {
  return request(`/api/wrong-notes/${questionId}/ai-analysis`, { method: 'POST' })
}

export function retryWrongNoteAiAnalysis(questionId: number): Promise<WrongAnswerAnalysis> {
  return request(`/api/wrong-notes/${questionId}/ai-analysis/retry`, { method: 'POST' })
}
