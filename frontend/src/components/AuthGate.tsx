import { useQuery } from '@tanstack/react-query'
import { useLocation } from '@tanstack/react-router'
import { useEffect, useState, type ReactNode } from 'react'
import { getAuthSession } from '../lib/auth-api'
import { consumeAuthReturnLocation } from '../lib/auth-return'
import { AccessContext } from '../lib/access-context'
import { isPublicPage } from '../lib/access'
import { consumeLoginCancelled } from '../lib/login-cancel-notice'
import { loginActionForPath, type LoginAction } from '../lib/login-action'
import { LoginModal } from './LoginModal'
import { useToast } from './toast/ToastProvider'

type LoginRequest = { destination: string; action?: LoginAction }

/** Resolves the session before mounting any page that can query personal data. */
export function AuthGate({ children }: { children: ReactNode }) {
  const location = useLocation()
  const { showToast } = useToast()
  const [loginRequest, setLoginRequest] = useState<LoginRequest | null>(null)
  const session = useQuery({ queryKey: ['auth-session'], queryFn: getAuthSession, retry: false, staleTime: 60_000 })
  const authenticated = session.data?.authenticated === true
  const currentUrl = `${location.pathname}${location.searchStr}${location.hash ? `#${location.hash.replace(/^#/, '')}` : ''}`

  useEffect(() => {
    if (consumeLoginCancelled()) showToast('info', 'Google 로그인을 취소했습니다. 공개 학습은 계속 이용할 수 있습니다.')
  }, [showToast])

  useEffect(() => {
    if (authenticated) setLoginRequest(null)
    if (authenticated && location.pathname === '/') {
      const returnTo = consumeAuthReturnLocation()
      if (returnTo && returnTo !== currentUrl) window.location.replace(returnTo)
    }
  }, [authenticated, currentUrl, location.pathname])

  useEffect(() => {
    if (!session.isPending && !authenticated && !isPublicPage(location.pathname)) {
      setLoginRequest({ destination: currentUrl, action: loginActionForPath(location.pathname) })
    }
  }, [authenticated, currentUrl, location.pathname, session.isPending])

  if (session.isPending) return <p className="route-message" role="status">로그인 상태를 확인하는 중입니다…</p>

  const requestLogin = (url?: string, action?: LoginAction) => {
    const destination = url ?? currentUrl
    setLoginRequest({ destination, action: action ?? loginActionForPath(new URL(destination, window.location.origin).pathname) })
  }

  return <AccessContext.Provider value={{ authenticated, requestLogin }}>
    {session.isError && <div className="route-message error" role="alert">
      로그인 상태를 확인하지 못했습니다. 공개 콘텐츠는 계속 읽을 수 있습니다.
      <button type="button" className="text-button" onClick={() => void session.refetch()}>다시 확인</button>
    </div>}
    {children}
    {loginRequest !== null && !authenticated && <LoginModal
      destination={loginRequest.destination}
      action={loginRequest.action}
      deniedAccount={session.data?.deniedAccount}
      onClose={() => {
        setLoginRequest(null)
        if (!isPublicPage(location.pathname)) window.location.replace('/')
      }} />}
  </AccessContext.Provider>
}
