import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { authSessionOptions, clearCloudSession } from './auth-session'
import { ApiRequestError } from './http'

export function createAppQueryClient() {
  const handleSessionExpiry = (error: unknown) => {
    if (!(error instanceof ApiRequestError) || error.status !== 401 || error.code !== 'UNAUTHENTICATED') return
    const session = client.getQueryData(authSessionOptions.queryKey)
    if (session?.mode === 'CLOUD' && session.authenticated) clearCloudSession(client)
  }
  const client = new QueryClient({
    queryCache: new QueryCache({ onError: handleSessionExpiry }),
    mutationCache: new MutationCache({ onError: handleSessionExpiry }),
    defaultOptions: {
      queries: {
        retry: (failureCount, error) => {
          if (error instanceof ApiRequestError && (error.status === 401 || error.status === 403)) return false
          return failureCount < 2
        },
      },
      mutations: { retry: false },
    },
  })
  return client
}
