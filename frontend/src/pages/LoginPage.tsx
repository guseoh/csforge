import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import { AuthPanel, type AuthPanelVariant } from '../components/AuthPanel'
import { isPublicPage } from '../lib/access'
import { getAuthSession } from '../lib/auth-api'
import { consumeAuthReturnLocation } from '../lib/auth-return'
import { markLoginCancelled } from '../lib/login-cancel-notice'

export function LoginPage() {
  const navigate = useNavigate({ from: '/login' })
  const session = useQuery({
    queryKey: ['auth-session'],
    queryFn: getAuthSession,
    retry: false,
    staleTime: 5 * 60 * 1000,
  })

  const loginOutcome = new URLSearchParams(window.location.search).get('error')
  useEffect(() => {
    if (loginOutcome === 'cancelled' && session.data && !session.data.authenticated && !session.data.deniedAccount) {
      const returnTo = consumeAuthReturnLocation()
      markLoginCancelled()
      window.location.replace(returnTo && isPublicPage(new URL(returnTo, window.location.origin).pathname) ? returnTo : '/')
      return
    }
    if (session.data?.authenticated) {
      const returnTo = consumeAuthReturnLocation()
      if (returnTo) {
        window.location.replace(returnTo)
      } else {
        void navigate({ to: '/', replace: true })
      }
    }
  }, [loginOutcome, navigate, session.data])

  let variant: AuthPanelVariant = 'sign-in'
  if (session.isPending || session.data?.authenticated) variant = 'checking'
  else if (session.data?.deniedAccount) variant = 'denied'
  else if (session.isError) variant = 'session-error'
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
            deniedAccount={session.data?.deniedAccount}
            onRetrySession={() => void session.refetch()}
          />
        </div>
      </section>
    </div>
  )
}
