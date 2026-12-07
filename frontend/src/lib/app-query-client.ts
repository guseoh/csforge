import { QueryClient } from '@tanstack/react-query'
import type { AuthSession } from './auth-api'
import { authSessionOptions, clearCloudSession, purgePrivateSession } from './auth-session'
import { ApiRequestError, setPrivateRequestSession } from './http'
import { SessionChangedError } from './session-generation'

/** Retry only transient query failures, not permanent HTTP errors or cancelled sessions. */
export function shouldRetryRead(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2 || error instanceof SessionChangedError) return false
  if (error instanceof ApiRequestError) return [408, 500, 502, 503, 504].includes(error.status)
  return error instanceof TypeError || (error instanceof Error && error.name === 'TimeoutError')
}

export function createAppQueryClient() {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetryRead,
      },
      mutations: { retry: false },
    },
  })

  const confirmedSession = () => {
    const state = client.getQueryState(authSessionOptions.queryKey)
    return state?.status === 'success' ? state.data : undefined
  }
  let previousOwner: AuthSession | undefined
  client.getQueryCache().subscribe((event) => {
    if (event.query.queryKey[0] !== authSessionOptions.queryKey[0]) return
    if (event.type !== 'updated' && event.type !== 'removed') return
    const session = confirmedSession()
    const owner = session?.mode === 'CLOUD' && session.authenticated ? session : undefined
    const ownerChanged = previousOwner && (!owner || previousOwner.email !== owner.email)
    previousOwner = owner
    if (ownerChanged) purgePrivateSession(client)
  })

  setPrivateRequestSession({
    isConfirmed: () => confirmedSession()?.authenticated === true,
    onExpired: () => {
      if (confirmedSession()?.mode === 'CLOUD') clearCloudSession(client)
    },
  })
  return client
}
