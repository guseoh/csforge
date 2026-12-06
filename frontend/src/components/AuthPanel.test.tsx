import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthPanel, type AuthPanelVariant } from './AuthPanel'
import { loginActionForPath } from '../lib/login-action'

const auth = vi.hoisted(() => ({ startGoogleLogin: vi.fn(), logout: vi.fn(() => Promise.resolve()) }))
vi.mock(import('../lib/auth-api'), async (importOriginal) => ({ ...await importOriginal(), ...auth }))
vi.mock('@tanstack/react-router', () => ({ Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a> }))

function render(variant: AuthPanelVariant, props: Partial<Parameters<typeof AuthPanel>[0]> = {}) {
  return renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>
    <AuthPanel variant={variant} titleId="t" {...props} />
  </QueryClientProvider>)
}

describe('AuthPanel', () => {
  beforeEach(() => {
    auth.startGoogleLogin.mockReset()
    auth.logout.mockClear()
  })

  it('puts the single Google action before the public exit and drops internal deployment wording', () => {
    const html = render('sign-in')
    expect(html).toContain('<h1 id="t" class="auth-title">내 학습 공간에 로그인</h1>')
    expect(html.indexOf('Google 계정으로 로그인')).toBeLessThan(html.indexOf('공개 학습 보기'))
    expect(html).not.toContain('Cloud')
    expect(html).not.toContain('role="alert"')
  })

  it('names the requested owner-only action in the dialog', () => {
    const html = render('sign-in', { headingLevel: 2, action: 'QUIZ', destination: '/quiz/41', onContinuePublic: () => {} })
    expect(html).toContain('<h2 id="t" class="auth-title">문제 풀기는 로그인 후 이용할 수 있습니다</h2>')
    expect(html).toContain('로그인하면 지금 보던 화면으로 돌아옵니다.')
    expect(html).toContain('로그인하지 않고 공개 학습 계속하기')
  })

  it('shows which account was denied and offers another account', () => {
    const html = render('denied', { deniedAccount: 'o••••@example.com' })
    expect(html).toContain('o••••@example.com')
    expect(html).toContain('다른 Google 계정으로 로그인')
    expect(html).toContain('공개 학습 보기')
  })

  it('renders failures as alerts at body size', () => {
    expect(render('oauth-failed')).toContain('role="alert"')
    expect(render('session-error')).toContain('다시 확인')
    expect(render('checking')).toContain('aria-busy="true"')
  })
})

describe('loginActionForPath', () => {
  it('maps owner-only routes to the action named in the login dialog', () => {
    expect(loginActionForPath('/quiz/41')).toBe('QUIZ')
    expect(loginActionForPath('/wrong-notes/3')).toBe('WRONG_NOTE')
    expect(loginActionForPath('/review')).toBe('REVIEW')
    expect(loginActionForPath('/learning/java/topics/2/focus')).toBe('PROGRESS')
    expect(loginActionForPath('/concepts/1')).toBeUndefined()
  })
})
