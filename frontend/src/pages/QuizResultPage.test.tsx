import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError } from '../lib/http'
import type { QuizQuestionResult } from '../lib/quiz-api'

const mocks = vi.hoisted(() => ({
  result: { data: null as unknown, error: null as unknown, isPending: false, isError: false, refetch: vi.fn() },
  navigate: vi.fn(),
  mutationIsError: false,
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params }: { children: ReactNode; to?: string; params?: { questionId?: string } }) => (
    <a href={to?.replace('$questionId', params?.questionId ?? '') ?? '#'}>{children}</a>
  ),
  useNavigate: () => mocks.navigate,
  useParams: () => ({ quizId: '41' }),
}))

vi.mock('@tanstack/react-query', () => ({
  useQuery: () => mocks.result,
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useMutation: () => ({ isPending: false, isError: mocks.mutationIsError, mutate: vi.fn() }),
}))

import { QuizResultPage } from './QuizResultPage'

function resultQuestion(overrides: Partial<QuizQuestionResult> = {}): QuizQuestionResult {
  return {
    questionId: 1,
    position: 0,
    promptMarkdown: '테스트 문항',
    questionType: 'MULTIPLE_CHOICE',
    difficulty: 'LEVEL_2',
    concepts: [],
    choices: [],
    selectedChoiceKey: 'A',
    answerText: null,
    reviewNeeded: false,
    wrongNoteAvailable: false,
    reviewScheduleStatus: null,
    gradingStatus: 'GRADED',
    correct: false,
    correctChoiceKey: 'B',
    acceptedAnswers: [],
    modelAnswer: null,
    explanationMarkdown: null,
    answeredAt: '2026-09-12T00:00:00Z',
    gradedAt: '2026-09-12T00:00:01Z',
    ...overrides,
  }
}

function renderSubmittedResult(
  questions: QuizQuestionResult[],
  counts: { correct: number; wrong: number; unanswered: number; selfCheckPending?: number },
  source: 'STANDARD' | 'WRONG_RETRY' | 'REVIEW' = 'STANDARD',
) {
  const selfCheckPending = counts.selfCheckPending ?? 0
  const gradedCount = counts.correct + counts.wrong
  mocks.result.data = {
    quizId: 41,
    status: selfCheckPending > 0 ? 'SUBMITTED' : 'COMPLETED',
    source,
    total: questions.length,
    correct: counts.correct,
    wrong: counts.wrong,
    unanswered: counts.unanswered,
    selfCheckPending,
    accuracy: gradedCount === 0 ? null : counts.correct / gradedCount,
    breakdown: [],
    questions,
  }

  return renderToStaticMarkup(<QuizResultPage />)
}

describe('QuizResultPage', () => {
  beforeEach(() => {
    mocks.result.data = null
    mocks.result.error = null
    mocks.result.isPending = false
    mocks.result.isError = false
    mocks.result.refetch.mockReset()
    mocks.navigate.mockReset()
    mocks.mutationIsError = false
  })

  it('offers to resume an in-progress quiz when result access conflicts', () => {
    mocks.result.isError = true
    mocks.result.error = new ApiRequestError('Quiz must be submitted before its result is available', 409, 'QUIZ_INVALID_STATE')

    const markup = renderToStaticMarkup(<QuizResultPage />)

    expect(markup).toContain('아직 풀이 중')
    expect(markup).toContain('문제 풀이를 먼저 마무리해 주세요.')
    expect(markup).toContain('계속 풀기')
  })

  it('shows a new-quiz action when the quiz no longer exists', () => {
    mocks.result.isError = true
    mocks.result.error = new ApiRequestError('Quiz not found', 404, 'QUIZ_NOT_FOUND')

    const markup = renderToStaticMarkup(<QuizResultPage />)

    expect(markup).toContain('이 문제 풀이 기록을 찾을 수 없습니다.')
    expect(markup).toContain('새 문제 시작')
  })

  it('shows the actual selected and correct choice content with the explanation', () => {
    mocks.result.data = {
      quizId: 41,
      status: 'COMPLETED',
      source: 'STANDARD',
      total: 1,
      correct: 0,
      wrong: 1,
      unanswered: 0,
      selfCheckPending: 0,
      accuracy: 0,
      breakdown: [],
      questions: [{
        questionId: 9,
        position: 0,
        promptMarkdown: '다음 코드의 결과를 고르세요.',
        questionType: 'MULTIPLE_CHOICE',
        difficulty: 'LEVEL_3',
        concepts: [{ id: 3, slug: 'pass-by-value', title: 'Pass-by-value', areaSlug: 'java', areaName: 'Java', level: 1 }],
        choices: [
          { choiceKey: 'A', contentMarkdown: '`caller`의 변수도 새 객체를 가리킨다.', rationaleMarkdown: '선택지 A의 근거' },
          { choiceKey: 'B', contentMarkdown: '매개변수의 **복사된 참조 값만** 재대입된다.', rationaleMarkdown: '정답 선택지의 근거' },
          { choiceKey: 'C', contentMarkdown: '다른 결과를 낸다.', rationaleMarkdown: '세 번째 선택지의 근거' },
        ],
        selectedChoiceKey: 'A',
        answerText: null,
        reviewNeeded: false,
        wrongNoteAvailable: true,
        reviewScheduleStatus: 'SCHEDULED',
        gradingStatus: 'GRADED',
        correct: false,
        correctChoiceKey: 'B',
        acceptedAnswers: [],
        modelAnswer: null,
        explanationMarkdown: 'Java는 참조형도 **참조 값 자체를 복사**해 전달합니다.',
        answeredAt: '2026-09-12T00:00:00Z',
        gradedAt: '2026-09-12T00:00:01Z',
      }],
    }

    const markup = renderToStaticMarkup(<QuizResultPage />)

    expect(markup).toContain('선택지 A')
    expect(markup).toContain('caller')
    expect(markup).toContain('선택지 B')
    expect(markup).toContain('복사된 참조 값만')
    expect(markup).toContain('이 선택지가 틀린 이유')
    expect(markup).toContain('<span class="result-status result-status-wrong">오답</span>')
    expect(markup).toContain('선택지 A의 근거')
    expect(markup).toContain('이 선택지가 맞는 이유')
    expect(markup).toContain('정답 선택지의 근거')
    expect(markup).toContain('나머지 선택지 이유 보기')
    expect(markup).toContain('세 번째 선택지의 근거')
    expect(markup).toContain('<details class="choice-rationale-disclosure">')
    expect(markup).toContain('왜 이렇게 판단하나')
    expect(markup).toContain('Pass-by-value')
    expect(markup).toContain('overflow-menu')
    expect(markup).toContain('이 문제 다시 풀기')
    expect(markup).toContain('<a href="/wrong-notes/9">오답 노트 열기</a>')
    expect(markup).toContain('복습 일정에 등록됨')
    expect(markup).toContain('이 개념 다른 문제 풀기')
    expect(markup.indexOf('왜 이렇게 판단하나')).toBeLessThan(markup.indexOf('이 문제 다시 풀기'))
  })

  it('keeps concept navigation on correct results without adding retry actions', () => {
    mocks.result.data = {
      quizId: 41,
      status: 'COMPLETED',
      source: 'STANDARD',
      total: 1,
      correct: 1,
      wrong: 0,
      unanswered: 0,
      selfCheckPending: 0,
      accuracy: 1,
      breakdown: [],
      questions: [{
        questionId: 12,
        position: 0,
        promptMarkdown: '정답 문제입니다.',
        questionType: 'SHORT_ANSWER',
        difficulty: 'LEVEL_2',
        concepts: [{ id: 4, slug: 'concept', title: '관련 Concept', areaSlug: 'java', areaName: 'Java', level: 1 }],
        choices: [],
        selectedChoiceKey: null,
        answerText: '정답',
        reviewNeeded: false,
        wrongNoteAvailable: false,
        reviewScheduleStatus: null,
        gradingStatus: 'GRADED',
        correct: true,
        correctChoiceKey: null,
        acceptedAnswers: ['정답'],
        modelAnswer: null,
        explanationMarkdown: '정답 해설',
        answeredAt: null,
        gradedAt: null,
      }],
    }

    const markup = renderToStaticMarkup(<QuizResultPage />)

    expect(markup).toContain('관련 Concept')
    expect(markup).not.toContain('이 문제 다시 풀기')
    expect(markup).not.toContain('이 개념 다른 문제 풀기')
  })

  it('shows the model answer before self-check actions', () => {
    mocks.result.data = {
      quizId: 41,
      status: 'SUBMITTED',
      source: 'STANDARD',
      total: 1,
      correct: 0,
      wrong: 0,
      unanswered: 0,
      selfCheckPending: 1,
      accuracy: null,
      breakdown: [],
      questions: [{
        questionId: 11,
        position: 0,
        promptMarkdown: '두 상태의 차이를 설명하세요.',
        questionType: 'DESCRIPTIVE',
        difficulty: 'LEVEL_3',
        concepts: [],
        choices: [],
        selectedChoiceKey: null,
        answerText: '내가 작성한 설명',
        reviewNeeded: false,
        wrongNoteAvailable: true,
        reviewScheduleStatus: 'SCHEDULED',
        gradingStatus: 'SELF_CHECK_REQUIRED',
        correct: null,
        correctChoiceKey: null,
        acceptedAnswers: [],
        modelAnswer: '핵심 상태 변화가 포함된 **모범 답안**',
        explanationMarkdown: '상태가 바뀌는 시점을 기준으로 비교합니다.',
        answeredAt: '2026-09-12T00:00:00Z',
        gradedAt: null,
      }],
    }

    const markup = renderToStaticMarkup(<QuizResultPage />)

    expect(markup).toContain('판정된 답 없음 · 자기채점 1개 대기')
    expect(markup).toContain('내가 작성한 설명')
    expect(markup).toContain('모범 답안')
    expect(markup).toContain('내 답과 모범 답안을 비교해 직접 판정하세요.')
    expect(markup).toContain('자기채점 대기')
    expect(markup).toContain('맞았어요')
    expect(markup).toContain('틀렸어요')
    expect(markup).not.toContain('/wrong-notes/11')
    expect(markup).not.toContain('복습 일정에 등록됨')
    expect(markup).not.toContain('복습 일정에 등록된 문항')
  })

  it('labels partial accuracy over graded answers and lists unanswered separately', () => {
    mocks.result.data = {
      quizId: 41,
      status: 'SUBMITTED',
      source: 'STANDARD',
      total: 4,
      correct: 1,
      wrong: 1,
      unanswered: 1,
      selfCheckPending: 1,
      accuracy: 1 / 2,
      breakdown: [],
      questions: [],
    }

    const markup = renderToStaticMarkup(<QuizResultPage />)

    expect(markup).toContain('>50%</strong>')
    expect(markup).toContain('판정 2문항 중 1개 정답 · 미답변 1개(정확도 제외) · 자기채점 1개 대기')
    expect(markup).not.toContain('1/4개 정답')
  })

  it('keeps legacy result content readable when every choice rationale is null', () => {
    mocks.result.data = {
      quizId: 41,
      status: 'COMPLETED',
      source: 'STANDARD',
      total: 1,
      correct: 0,
      wrong: 1,
      unanswered: 0,
      selfCheckPending: 0,
      accuracy: 0,
      breakdown: [],
      questions: [{
        questionId: 13,
        position: 0,
        promptMarkdown: '기존 문제',
        questionType: 'MULTIPLE_CHOICE',
        difficulty: 'LEVEL_2',
        concepts: [],
        choices: [
          { choiceKey: 'A', contentMarkdown: '내 답', rationaleMarkdown: null },
          { choiceKey: 'B', contentMarkdown: '정답', rationaleMarkdown: null },
        ],
        selectedChoiceKey: 'A',
        answerText: null,
        reviewNeeded: false,
        wrongNoteAvailable: false,
        reviewScheduleStatus: null,
        gradingStatus: 'GRADED',
        correct: false,
        correctChoiceKey: 'B',
        acceptedAnswers: [],
        modelAnswer: null,
        explanationMarkdown: '기존 핵심 해설',
        answeredAt: null,
        gradedAt: null,
      }],
    }

    const markup = renderToStaticMarkup(<QuizResultPage />)

    expect(markup).toContain('기존 핵심 해설')
    expect(markup).not.toContain('choice-rationale')
    expect(markup).not.toContain('이 선택지가 틀린 이유')
    expect(markup).not.toContain('이 선택지가 맞는 이유')
  })

  it('labels a submitted unanswered multiple-choice question as unanswered, not wrong', () => {
    const markup = renderSubmittedResult([
      resultQuestion({ selectedChoiceKey: null, gradingStatus: 'GRADED', correct: false }),
    ], { correct: 0, wrong: 0, unanswered: 1 })

    expect(markup).toContain('<span class="result-status result-status-unanswered">미답변</span>')
    expect(markup).not.toContain('<span class="result-status result-status-wrong">오답</span>')
    expect(markup).toContain('<div><span>오답</span><strong>0</strong></div>')
    expect(markup).toContain('<div><span>미답변</span><strong>1</strong></div>')
    expect(markup).toContain('1문항 모두 미답변')
    expect(markup.indexOf('미답변 1문항 다시 풀기')).toBeLessThan(markup.indexOf('result-unanswered-row'))
    expect(markup).not.toContain('/wrong-notes/1')
    expect(markup).not.toContain('복습 일정에 등록됨')
  })

  it('labels a submitted blank text answer as unanswered, not wrong', () => {
    const markup = renderSubmittedResult([
      resultQuestion({ questionType: 'SHORT_ANSWER', selectedChoiceKey: null, answerText: '  ', gradingStatus: 'GRADED', correct: false }),
    ], { correct: 0, wrong: 0, unanswered: 1 })

    expect(markup).toContain('<span class="result-status result-status-unanswered">미답변</span>')
    expect(markup).not.toContain('<span class="result-status result-status-wrong">오답</span>')
    expect(markup).toContain('1문항 모두 미답변')
    expect(markup.indexOf('미답변 1문항 다시 풀기')).toBeLessThan(markup.indexOf('result-unanswered-row'))
  })

  it('keeps answered wrong and unanswered questions separate while retrying both', () => {
    const markup = renderSubmittedResult([
      resultQuestion({ questionId: 31, position: 0 }),
      resultQuestion({ questionId: 32, position: 1, selectedChoiceKey: null }),
    ], { correct: 0, wrong: 1, unanswered: 1 })

    expect(markup).toContain('<span class="result-status result-status-wrong">오답</span>')
    expect(markup).toContain('<span class="result-status result-status-unanswered">미답변</span>')
    expect(markup.match(/class="quiz-result-question /g)).toHaveLength(1)
    expect(markup.match(/class="result-unanswered-row"/g)).toHaveLength(1)
    expect(markup).toContain('<div><span>오답</span><strong>1</strong></div>')
    expect(markup).toContain('<div><span>미답변</span><strong>1</strong></div>')
    expect(markup).toContain('오답·미답변 다시 풀기')
  })

  it('schedules a correct answer when review was explicitly requested', () => {
    const markup = renderSubmittedResult([
      resultQuestion({ correct: true, reviewNeeded: true, wrongNoteAvailable: false, reviewScheduleStatus: 'SCHEDULED' }),
    ], { correct: 1, wrong: 0, unanswered: 0 })

    expect(markup).toContain('복습 일정에 등록됨')
    expect(markup).toContain('복습 일정에 등록된 문항이 있습니다.')
    expect(markup.indexOf('복습 일정에 등록된 문항이 있습니다.')).toBeLessThan(markup.indexOf('correct-result-disclosure'))
    expect(markup).not.toContain('/wrong-notes/1')
  })

  it('keeps existing review and wrong-note state after a correct retry', () => {
    const markup = renderSubmittedResult([
      resultQuestion({ correct: true, wrongNoteAvailable: true, reviewScheduleStatus: 'SCHEDULED' }),
    ], { correct: 1, wrong: 0, unanswered: 0 }, 'WRONG_RETRY')

    expect(markup).toContain('이번에는 정답입니다. 기존 복습 일정은 계속됩니다.')
    expect(markup).toContain('<a href="/wrong-notes/1">오답 노트 열기</a>')
    expect(markup).not.toContain('복습 일정 완료')
  })

  it('shows a mastered schedule as completed', () => {
    const markup = renderSubmittedResult([
      resultQuestion({ correct: true, reviewScheduleStatus: 'MASTERED' }),
    ], { correct: 1, wrong: 0, unanswered: 0 }, 'REVIEW')

    expect(markup).toContain('복습 일정 완료')
    expect(markup).toContain('완료된 복습 일정도 있습니다.')
  })
})

describe('QuizResultPage #212 outcome feedback', () => {
  beforeEach(() => {
    mocks.result.data = null
    mocks.result.error = null
    mocks.result.isPending = false
    mocks.result.isError = false
    mocks.mutationIsError = false
  })

  it.each([
    ['MULTIPLE_CHOICE', 'A', null],
    ['SHORT_ANSWER', null, 'wrong response'],
    ['DESCRIPTIVE', null, 'wrong explanation'],
    ['SCENARIO', null, 'wrong situation analysis'],
  ] as const)('compares incorrect %s answers and offers a new quiz', (questionType, selectedChoiceKey, answerText) => {
    const markup = renderSubmittedResult([
      resultQuestion({ questionType, selectedChoiceKey, answerText, correct: false }),
    ], { correct: 0, wrong: 1, unanswered: 0 })
    expect(markup).toContain('내 답')
    expect(markup).toContain(questionType === 'MULTIPLE_CHOICE' ? '정답' : questionType === 'SHORT_ANSWER' ? '허용 답안' : '모범 답안')
    expect(markup).toContain('이 문제 다시 풀기')
    expect(markup).toContain('새 Quiz를 만들어 다시 풀며, 기존 답안·점수·오답 기록은 그대로 보존됩니다.')
  })

  it.each(['MULTIPLE_CHOICE', 'SHORT_ANSWER', 'DESCRIPTIVE', 'SCENARIO'] as const)(
    'does not misclassify an unanswered %s question as a wrong submitted answer',
    (questionType) => {
      const markup = renderSubmittedResult([
        resultQuestion({ questionType, selectedChoiceKey: null, answerText: null, correct: false }),
      ], { correct: 0, wrong: 0, unanswered: 1 })
      expect(markup).toContain('result-status-unanswered')
      expect(markup).not.toContain('result-status-wrong')
    },
  )

  it.each(['DESCRIPTIVE', 'SCENARIO'] as const)(
    'keeps pending %s out of finalized score and offers self-check retry feedback',
    (questionType) => {
      mocks.mutationIsError = true
      const markup = renderSubmittedResult([
        resultQuestion({
          questionType, selectedChoiceKey: null, answerText: '내 설명',
          gradingStatus: 'SELF_CHECK_REQUIRED', correct: null, modelAnswer: '모범 비교 근거',
        }),
      ], { correct: 0, wrong: 0, unanswered: 0, selfCheckPending: 1 })
      expect(markup).toContain('자기채점 대기')
      expect(markup).toContain('판정된 답 없음')
      expect(markup).toContain('자기채점 결과를 저장하지 못했습니다.')
      expect(markup).not.toContain('result-status-wrong')
      expect(markup).not.toContain('result-status-unanswered')
    },
  )

  it('keeps a completed successful attempt separate from retry history', () => {
    const markup = renderSubmittedResult([
      resultQuestion({ questionType: 'SHORT_ANSWER', selectedChoiceKey: null, answerText: 'accepted', correct: true }),
    ], { correct: 1, wrong: 0, unanswered: 0 })
    expect(markup).toContain('result-status-correct')
    expect(markup).not.toContain('새 Quiz를 만들어 다시 풀며')
  })

  it('handles an empty finalized result without inventing retryable questions', () => {
    const markup = renderSubmittedResult([], { correct: 0, wrong: 0, unanswered: 0 })
    expect(markup).toContain('다시 확인할 오답이나 미답변이 없습니다.')
    expect(markup).not.toContain('새 Quiz를 만들어 다시 풀며')
  })

  it('keeps button count compact (<= 4) for 10 questions with 1 correct, 1 wrong, and 8 unanswered', () => {
    const questions: QuizQuestionResult[] = [
      resultQuestion({ questionId: 100, position: 0, selectedChoiceKey: 'B', correctChoiceKey: 'B', correct: true }),
      resultQuestion({ questionId: 101, position: 1, selectedChoiceKey: 'A', correctChoiceKey: 'B', correct: false, wrongNoteAvailable: true }),
      ...Array.from({ length: 8 }, (_, idx) =>
        resultQuestion({ questionId: 102 + idx, position: 2 + idx, selectedChoiceKey: null, correct: false }),
      ),
    ]
    const markup = renderSubmittedResult(questions, { correct: 1, wrong: 1, unanswered: 8 })
    const buttonCount = (markup.match(/<button\b/g) ?? []).length
    expect(buttonCount).toBeLessThanOrEqual(4)
    expect(markup).toContain('8문항 이어서 풀기')
    expect(markup.match(/class="result-unanswered-row"/g)).toHaveLength(8)
  })

  it('renders rubric checklist for pending self-check questions and collapses short-answer aliases', () => {
    const markup = renderSubmittedResult([
      resultQuestion({
        questionId: 201,
        position: 0,
        questionType: 'SCENARIO',
        selectedChoiceKey: null,
        answerText: '내 서술 답안',
        gradingStatus: 'SELF_CHECK_REQUIRED',
        correct: null,
        modelAnswer: '모범 답안',
        rubric: [
          { key: 'reclaim', pointMarkdown: '커널이 먼저 회수를 시도한다', required: true },
          { key: 'cpu', pointMarkdown: 'CPU는 스로틀링된다', required: false },
        ],
      }),
      resultQuestion({
        questionId: 202,
        position: 1,
        questionType: 'SHORT_ANSWER',
        selectedChoiceKey: null,
        answerText: '틀린 답',
        gradingStatus: 'GRADED',
        correct: false,
        acceptedAnswers: ['2 μs', '2μs', '2us'],
      }),
    ], { correct: 0, wrong: 1, unanswered: 0, selfCheckPending: 1 })

    expect(markup).toContain('채점 기준 체크리스트')
    expect(markup).toContain('커널이 먼저 회수를 시도한다')
    expect(markup).toContain('필수 0/1')
    expect(markup).toContain('허용 별칭 2개 더 보기')
  })
})
