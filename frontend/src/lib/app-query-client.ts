import { QueryClient } from '@tanstack/react-query'
import type { AuthSession } from './auth-api'
import { authSessionOptions, clearCloudSession, purgePrivateSession } from './auth-session'
import { ApiRequestError, setPrivateRequestSession } from './http'
import { SessionChangedError } from './session-generation'

export function createAppQueryClient() {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failureCount, error) => {
          if (error instanceof SessionChangedError) return false
          if (error instanceof ApiRequestError && (error.status === 401 || error.status === 403)) return false
          return failureCount < 2
        },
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
