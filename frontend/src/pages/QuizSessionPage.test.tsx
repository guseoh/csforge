import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  query: { data: null as unknown, isPending: false, isError: false, refetch: vi.fn() },
  mutation: { isPending: false, isError: false, mutate: vi.fn() },
  mutationOptions: null as unknown,
  persistence: null as unknown,
  getQuizSession: vi.fn(),
  getQuizResult: vi.fn(),
  submitQuiz: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: ReactNode }) => <a href="#">{children}</a>,
  useNavigate: () => mocks.navigate,
  useParams: () => ({ quizId: '41' }),
}))
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => mocks.query,
  useMutation: (options: unknown) => {
    mocks.mutationOptions = options
    return mocks.mutation
  },
}))
vi.mock('../lib/quiz-api', () => ({
  getQuizResult: mocks.getQuizResult,
  getQuizSession: mocks.getQuizSession,
  submitQuiz: mocks.submitQuiz,
}))
vi.mock('../lib/use-quiz-session-persistence', () => ({
  emptyQuizDraft: { selectedChoiceKey: null, answerText: null, reviewNeeded: false, answeredAt: null },
  useQuizSessionPersistence: () => mocks.persistence,
}))
vi.mock('../components/MarkdownContent', () => ({
  MarkdownContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

import { canEditQuizAnswerByShortcut, QuizSessionPage, shouldIgnoreQuizShortcutTarget } from './QuizSessionPage'

describe('QuizSessionPage submit recovery', () => {
  beforeEach(() => {
    mocks.navigate.mockReset()
    mocks.query = {
      data: {
        quizId: 41,
        status: 'IN_PROGRESS',
        source: 'STANDARD',
        startedAt: '2026-09-01T00:00:00Z',
        submittedAt: null,
        completedAt: null,
        expiresAt: null,
        expired: false,
        lastPosition: 0,
        answeredCount: 0,
        questions: [{
          questionId: 22,
          position: 0,
          promptMarkdown: 'A question',
          questionType: 'MULTIPLE_CHOICE',
          difficulty: 'LEVEL_2',
          concepts: [],
          choices: [{ choiceKey: 'A', contentMarkdown: 'Answer A' }],
          answer: null,
        }],
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    }
    mocks.mutation.isPending = false
    mocks.mutation.isError = false
    mocks.mutationOptions = null
    mocks.submitQuiz.mockReset()
    mocks.getQuizResult.mockReset()
    mocks.getQuizSession.mockReset()
    mocks.persistence = {
      position: 0,
      drafts: {},
      draft: { selectedChoiceKey: null, answerText: null, reviewNeeded: false, answeredAt: null },
      question: (mocks.query.data as { questions: unknown[] }).questions[0],
      saveStates: {},
      failedQuestionIds: [],
      savingCount: 0,
      localDraftUnavailable: false,
      positionSaveError: false,
      updateDraft: vi.fn(),
      flushAllDirtyAnswers: vi.fn(async () => undefined),
      retryQuestionSave: vi.fn(),
      clearLocalDrafts: vi.fn(),
      moveTo: vi.fn(),
    }
  })

  it('opens the result when submit committed but its response was lost', async () => {
    mocks.submitQuiz.mockRejectedValue(new Error('response lost'))
    mocks.getQuizResult.mockResolvedValue({ quizId: 41, status: 'COMPLETED' })
    renderToStaticMarkup(<QuizSessionPage />)

    const options = mocks.mutationOptions as {
      mutationFn: () => Promise<unknown>
      onMutate: () => number
      onError: (error: Error, variables: undefined, generation: number) => Promise<void>
    }
    await expect(options.mutationFn()).rejects.toThrow('response lost')
    await options.onError(new Error('response lost'), undefined, options.onMutate())

    expect(mocks.getQuizResult).toHaveBeenCalledWith(41)
    expect(mocks.persistence && (mocks.persistence as { clearLocalDrafts: ReturnType<typeof vi.fn> }).clearLocalDrafts).toHaveBeenCalled()
    expect(mocks.navigate).toHaveBeenCalledWith({ to: '/quiz/$quizId/result', params: { quizId: '41' } })
  })

  // Shortcut and persistence regression cases share the complete active-session fixture.
  it.each([
    ['IN_PROGRESS', false, true],
    ['IN_PROGRESS', true, false],
    ['SUBMITTED', false, false],
    ['COMPLETED', false, false],
    [undefined, false, false],
  ])('allows answer shortcuts only in an editable session (%s, expired=%s)', (status, expired, allowed) => {
    expect(canEditQuizAnswerByShortcut(status, expired)).toBe(allowed)
  })

  it('keeps options readable to screen readers and exposes pressed state', () => {
    const html = renderToStaticMarkup(<QuizSessionPage />)
    expect(html).toContain('aria-pressed="false"')
    expect(html).toContain('Answer A')
    expect(html).not.toContain('aria-label="선택지 A"')
    expect(html).toContain('모두 저장됨')
  })

  it('shows failure recovery without leaking correct answers before submission', () => {
    const persistence = mocks.persistence as {
      saveStates: Record<number, string>
      failedQuestionIds: number[]
      savingCount: number
    }
    persistence.saveStates = { 22: 'error' }
    persistence.failedQuestionIds = [22]
    persistence.savingCount = 0
    const html = renderToStaticMarkup(<QuizSessionPage />)
    expect(html).toContain('저장 실패 1개 문항')
    expect(html).toContain('저장 실패 · 다시 저장')
    expect(html).not.toContain('정답 선택지')
    expect(html).not.toContain('왜 이렇게 판단하나')
  })

  it('keeps shortcuts active on focused choice buttons while blocking text inputs and Enter on buttons', () => {
    const fakeElement = (tag: string, className = '') => ({
      closest: (selector: string) => {
        if (selector.includes(tag)) return { classList: { contains: (name: string) => className.split(' ').includes(name) } }
        return null
      },
    })
    const prevHTMLElement = globalThis.HTMLElement
    // Provide a lightweight constructor guard in node test environment
    globalThis.HTMLElement = Object as unknown as typeof HTMLElement
    try {
      const choiceBtn = fakeElement('button', 'choice-button selected')
      const submitBtn = fakeElement('button', 'primary-button')
      const editor = fakeElement('textarea')

      expect(shouldIgnoreQuizShortcutTarget(choiceBtn as unknown as EventTarget, 'ArrowRight')).toBe(false)
      expect(shouldIgnoreQuizShortcutTarget(choiceBtn as unknown as EventTarget, 'r')).toBe(false)
      expect(shouldIgnoreQuizShortcutTarget(choiceBtn as unknown as EventTarget, '2')).toBe(false)
      expect(shouldIgnoreQuizShortcutTarget(choiceBtn as unknown as EventTarget, 'Enter')).toBe(true)
      expect(shouldIgnoreQuizShortcutTarget(submitBtn as unknown as EventTarget, 'ArrowRight')).toBe(true)
      expect(shouldIgnoreQuizShortcutTarget(editor as unknown as EventTarget, 'ArrowRight')).toBe(true)
    } finally {
      globalThis.HTMLElement = prevHTMLElement
    }
  })
})
