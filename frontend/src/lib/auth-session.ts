import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { getAuthSession, type AuthSession } from './auth-api'

export const authSessionOptions = queryOptions({
  queryKey: ['auth-session'],
  queryFn: getAuthSession,
  staleTime: Infinity,
  retry: false,
  retryOnMount: false,
  refetchOnWindowFocus: false,
  refetchOnReconnect: (query) => query.state.status === 'error',
  networkMode: 'always',
})

export function clearCloudSession(queryClient: QueryClient) {
  const applicationQueries = { predicate: (query: { queryKey: readonly unknown[] }) => query.queryKey[0] !== authSessionOptions.queryKey[0] }
  void queryClient.cancelQueries()
  queryClient.setQueryData<AuthSession>(authSessionOptions.queryKey, {
    authenticated: false, mode: 'CLOUD', email: null, deniedAccount: null,
  })
  queryClient.removeQueries(applicationQueries)
  queryClient.getMutationCache().clear()
}
