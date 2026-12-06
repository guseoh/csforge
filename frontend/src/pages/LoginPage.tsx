import { Link, useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import { AuthPanel, type AuthPanelVariant } from '../components/AuthPanel'
import { isPublicPage } from '../lib/access'
import { useAuthSession } from '../lib/auth-session-context'
import { consumeAuthReturnLocation } from '../lib/auth-return'
import { markLoginCancelled } from '../lib/login-cancel-notice'

export function LoginPage() {
  const navigate = useNavigate({ from: '/login' })
  const { status, session, retry, retrying } = useAuthSession()

  const loginOutcome = new URLSearchParams(window.location.search).get('error')
  useEffect(() => {
    if (loginOutcome === 'cancelled' && status === 'anonymous' && !session.deniedAccount) {
      const returnTo = consumeAuthReturnLocation()
      markLoginCancelled()
      window.location.replace(returnTo && isPublicPage(new URL(returnTo, window.location.origin).pathname) ? returnTo : '/')
      return
    }
    if (status === 'authenticated') {
      const returnTo = consumeAuthReturnLocation()
      if (returnTo) {
        window.location.replace(returnTo)
      } else {
        void navigate({ to: '/', replace: true })
      }
    }
  }, [loginOutcome, navigate, session, status])

  let variant: AuthPanelVariant = 'sign-in'
  if (status === 'checking' || status === 'authenticated') variant = 'checking'
  else if (session?.deniedAccount) variant = 'denied'
  else if (status === 'error') variant = 'session-error'
  else if (loginOutcome && loginOutcome !== 'cancelled') variant = 'oauth-failed'

  return (
    <div className="auth-layout">
      <header className="auth-brand-bar">
        <Link className="brand" to="/"><span className="brand-mark" aria-hidden="true">CF</span><span>CSForge</span></Link>
      </header>
      <section className="auth-page">
        <div className="auth-card">
          <AuthPanel
            variant={variant}
            titleId="login-title"
            deniedAccount={session?.deniedAccount}
            onRetrySession={retry}
            retryingSession={retrying}
          />
        </div>
      </section>
    </div>
  )
}
