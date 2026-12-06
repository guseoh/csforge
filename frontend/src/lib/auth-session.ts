import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { getAuthSession, type AuthSession } from './auth-api'
import { advanceSessionGeneration } from './session-generation'

export const SESSION_STALE_MS = 60_000

export const authSessionOptions = queryOptions({
  queryKey: ['auth-session'],
  queryFn: getAuthSession,
  staleTime: SESSION_STALE_MS,
  retry: false,
  retryOnMount: false,
  refetchOnWindowFocus: (query) => query.state.status === 'error' ? 'always' : query.state.data?.mode === 'CLOUD',
  refetchOnReconnect: (query) => query.state.status === 'error' ? 'always' : query.state.data?.mode === 'CLOUD',
  networkMode: 'always',
})

export function purgePrivateSession(queryClient: QueryClient) {
  advanceSessionGeneration()
  const applicationQueries = { predicate: (query: { queryKey: readonly unknown[] }) => query.queryKey[0] !== authSessionOptions.queryKey[0] }
  void queryClient.cancelQueries(applicationQueries)
  queryClient.removeQueries(applicationQueries)
  queryClient.getMutationCache().clear()
}

export function clearCloudSession(queryClient: QueryClient) {
  // Stop a session check already in flight from restoring the previous owner.
  void queryClient.cancelQueries({ queryKey: authSessionOptions.queryKey, exact: true })
  queryClient.setQueryData<AuthSession>(authSessionOptions.queryKey, {
    authenticated: false, mode: 'CLOUD', email: null, deniedAccount: null,
  })
}
