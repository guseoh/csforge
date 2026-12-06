import { useQuery } from '@tanstack/react-query'
import { useLocation } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { authSessionOptions } from '../lib/auth-session'
import { AuthSessionContext } from '../lib/auth-session-context'
import { consumeAuthReturnLocation } from '../lib/auth-return'
import { AccessContext } from '../lib/access-context'
import { isPublicPage } from '../lib/access'
import { consumeLoginCancelled } from '../lib/login-cancel-notice'
import { loginActionForPath, type LoginAction } from '../lib/login-action'
import { LoginModal } from './LoginModal'
import { useToast } from './toast/ToastProvider'

type LoginRequest = { destination: string; action?: LoginAction }
const subscribeToHydration = () => () => {}

/** Provides the session while the shell renders and opens login only after an anonymous result. */
export function AuthProvider({ children, hydratePublic = false }: { children: ReactNode; hydratePublic?: boolean }) {
  const { pathname, href } = useLocation()
  const { showToast } = useToast()
  const [loginRequest, setLoginRequest] = useState<LoginRequest | null>(null)
  const query = useQuery(authSessionOptions)
  const hydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false)
  // The session request may finish before hydrateRoot. Its owner data is only displayed after hydration.
  const showSession = !hydratePublic || hydrated
  const { data, errorUpdatedAt, isError } = showSession ? query : { errorUpdatedAt: 0, isError: false, data: undefined }
  const { isFetching, refetch } = query
  useEffect(() => {
    if (hydratePublic) performance.mark('reader-hydrated')
  }, [hydratePublic])
  // Without cached data, a retry changes the query to pending. Keep the public fallback mounted.
  const sessionFailed = isError || (!data && errorUpdatedAt > 0)
  const session = sessionFailed ? undefined : data
  const status = sessionFailed ? 'error' : !session ? 'checking' : session.authenticated ? 'authenticated' : 'anonymous'
  const authenticated = status === 'authenticated'

  useEffect(() => {
    if (consumeLoginCancelled()) showToast('info', 'Google 로그인을 취소했습니다. 공개 학습은 계속 이용할 수 있습니다.')
  }, [showToast])

  useEffect(() => {
    if (!authenticated) return
    setLoginRequest(null)
    if (pathname === '/') {
      const returnTo = consumeAuthReturnLocation()
      if (returnTo && returnTo !== href) window.location.replace(returnTo)
    }
  }, [authenticated, href, pathname])

  const requestLogin = useCallback((url?: string, action?: LoginAction) => {
    if (status !== 'anonymous') return
    const destination = url ?? href
    setLoginRequest({ destination, action: action ?? loginActionForPath(new URL(destination, window.location.origin).pathname) })
  }, [href, status])
  const access = useMemo(() => ({ authenticated, requestLogin }), [authenticated, requestLogin])
  const retry = useCallback(() => void refetch({ cancelRefetch: false }), [refetch])
  const sessionContext = useMemo(() => session
    ? { status: session.authenticated ? 'authenticated' as const : 'anonymous' as const, session, retry, retrying: false }
    : { status: sessionFailed ? 'error' as const : 'checking' as const, session, retry, retrying: sessionFailed && isFetching },
  [session, sessionFailed, retry, isFetching])
  const activeLogin = status === 'anonymous'
    ? loginRequest ?? (isPublicPage(pathname) ? null : { destination: href, action: loginActionForPath(pathname) })
    : null

  return <AuthSessionContext.Provider value={sessionContext}>
    <AccessContext.Provider value={access}>
      {children}
      {activeLogin && <LoginModal
        destination={activeLogin.destination}
        action={activeLogin.action}
        deniedAccount={session?.deniedAccount}
        onClose={() => {
          setLoginRequest(null)
          if (!isPublicPage(pathname)) window.location.replace('/')
        }} />}
    </AccessContext.Provider>
  </AuthSessionContext.Provider>
}
