import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { logout, startGoogleLogin } from './auth-api'
import { storeAuthReturnLocation } from './auth-return'

/**
 * Starts Google sign-in once per click: remembers where to return, optionally clears a denied session first,
 * and keeps the button disabled while the browser leaves for Google.
 */
export function useGoogleSignIn(destination?: string) {
  const queryClient = useQueryClient()
  const activeRef = useRef(true)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    activeRef.current = true
    return () => { activeRef.current = false }
  }, [])

  const signIn = async ({ switchAccount = false }: { switchAccount?: boolean } = {}) => {
    if (pending) return
    setPending(true)
    setError('')
    try {
      if (switchAccount) {
        await logout()
        await queryClient.cancelQueries()
        queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'auth-session' })
        queryClient.setQueryData(['auth-session'], { authenticated: false, mode: 'CLOUD', email: null, deniedAccount: null })
      }
      if (!activeRef.current) return
      if (destination) {
        const url = new URL(destination, window.location.origin)
        if (url.origin !== window.location.origin || !storeAuthReturnLocation({ path: url.pathname, search: url.search, hash: url.hash })) {
          throw new Error('로그인 후 돌아올 위치를 저장하지 못했습니다. 브라우저 저장소 설정을 확인해 주세요.')
        }
      }
      startGoogleLogin({ selectAccount: switchAccount })
    } catch (failure) {
      if (!activeRef.current) return
      setError(failure instanceof Error ? failure.message : '로그인을 시작하지 못했습니다. 다시 시도해 주세요.')
      setPending(false)
    }
  }

  return { pending, error, signIn }
}
