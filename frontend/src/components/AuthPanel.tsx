import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { loginActionTitle, type LoginAction } from '../lib/login-action'
import { useGoogleSignIn } from '../lib/use-google-sign-in'

export type AuthPanelVariant = 'sign-in' | 'checking' | 'denied' | 'oauth-failed' | 'session-error'

type AuthPanelProps = {
  variant: AuthPanelVariant
  titleId: string
  /** Page uses h1; the dialog uses h2 under the page heading. */
  headingLevel?: 1 | 2
  action?: LoginAction
  destination?: string
  deniedAccount?: string | null
  onRetrySession?: () => void
  retryingSession?: boolean
  /** A dialog closes instead of navigating to public learning. */
  onContinuePublic?: () => void
}

/** 로그인 페이지와 로그인 모달이 공유하는 상태별 로그인 안내다. */
export function AuthPanel({ variant, titleId, headingLevel = 1, action, destination, deniedAccount, onRetrySession, retryingSession = false, onContinuePublic }: AuthPanelProps) {
  const { pending, error, signIn } = useGoogleSignIn(destination)
  const Heading = headingLevel === 1 ? 'h1' : 'h2'

  if (variant === 'checking') {
    return <div className="auth-panel" aria-busy="true" aria-labelledby={titleId}>
      <Heading id={titleId} className="auth-title">로그인 상태를 확인하는 중입니다</Heading>
      <span className="auth-skeleton-line" aria-hidden="true" />
      <span className="auth-skeleton-button" aria-hidden="true" />
    </div>
  }

  const continuePublic = onContinuePublic
    ? <button className="text-button auth-continue" type="button" onClick={onContinuePublic}>로그인하지 않고 공개 학습 계속하기</button>
    : <Link className="text-button auth-continue" to="/">로그인하지 않고 공개 학습 보기 →</Link>

  let title: string
  let description: ReactNode
  let alert: string | null = null
  let primary: ReactNode
  if (variant === 'denied') {
    title = '이 계정으로는 들어갈 수 없습니다'
    description = <>{deniedAccount ? <><strong className="auth-account">{deniedAccount}</strong> 계정은 </> : '지금 로그인한 계정은 '}이 학습 공간에 허용된 계정이 아닙니다.</>
    primary = <GoogleButton pending={pending} label="다른 Google 계정으로 로그인" onClick={() => void signIn({ switchAccount: true })} />
  } else if (variant === 'session-error') {
    title = '로그인 상태를 확인하지 못했습니다'
    description = '네트워크나 서버 상태를 확인한 뒤 다시 시도해 주세요.'
    alert = '로그인 상태 확인에 실패했습니다.'
    primary = <button className="primary-button auth-primary" type="button" disabled={retryingSession} onClick={onRetrySession}>{retryingSession ? '확인 중…' : '다시 확인'}</button>
  } else {
    title = loginActionTitle(action)
    description = action
      ? '개념과 참고 자료는 로그인 없이 계속 읽을 수 있습니다.'
      : '학습 기록, 문제 풀이, 오답 노트와 복습은 소유자 계정으로 로그인해야 이어집니다.'
    if (variant === 'oauth-failed') alert = 'Google 로그인을 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.'
    primary = <GoogleButton pending={pending} label="Google 계정으로 로그인" onClick={() => void signIn()} />
  }

  return <div className="auth-panel" aria-labelledby={titleId}>
    <Heading id={titleId} className="auth-title">{title}</Heading>
    <p className="auth-description">{description}</p>
    {(alert || error) && <p className="auth-alert" role="alert"><span aria-hidden="true">!</span>{error || alert}</p>}
    {primary}
    {destination && variant === 'sign-in' && <p className="auth-helper">로그인하면 지금 보던 화면으로 돌아옵니다.</p>}
    {continuePublic}
  </div>
}

function GoogleButton({ pending, label, onClick }: { pending: boolean; label: string; onClick: () => void }) {
  return <button className="auth-google-button" type="button" disabled={pending} aria-busy={pending} onClick={onClick}>
    <svg className="auth-google-mark" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
    </svg>
    <span>{pending ? 'Google로 이동 중…' : label}</span>
  </button>
}
