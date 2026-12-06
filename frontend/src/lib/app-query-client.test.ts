import { QueryObserver } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAppQueryClient } from './app-query-client'
import { authSessionOptions } from './auth-session'
import { ApiRequestError } from './http'

const owner = { authenticated: true, mode: 'CLOUD', email: 'owner@example.test' } as const

afterEach(() => vi.unstubAllGlobals())

describe('app session query', () => {
  it('shares the startup request with the observer and reuses the resolved session', async () => {
    const fetchSession = vi.fn(() => Promise.resolve(Response.json(owner)))
    vi.stubGlobal('fetch', fetchSession)
    const client = createAppQueryClient()
    const pending = client.prefetchQuery(authSessionOptions)
    const observer = new QueryObserver(client, authSessionOptions)
    const unsubscribe = observer.subscribe(() => {})

    try {
      await pending
      expect(observer.getCurrentResult().data).toEqual(owner)
      await client.fetchQuery(authSessionOptions)
      expect(fetchSession).toHaveBeenCalledTimes(1)
    } finally {
      unsubscribe()
      client.clear()
    }
  })

  it('keeps a failed session check distinct from anonymous and allows an explicit retry', async () => {
    const fetchSession = vi.fn()
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce(Response.json(owner))
    vi.stubGlobal('fetch', fetchSession)
    const client = createAppQueryClient()
    await client.prefetchQuery(authSessionOptions)
    const observer = new QueryObserver(client, authSessionOptions)
    const unsubscribe = observer.subscribe(() => {})

    try {
      expect(observer.getCurrentResult().isError).toBe(true)
      expect(observer.getCurrentResult().data).toBeUndefined()
      expect(fetchSession).toHaveBeenCalledTimes(1)
      await observer.refetch()
      expect(observer.getCurrentResult().data).toEqual(owner)
      expect(fetchSession).toHaveBeenCalledTimes(2)
    } finally {
      unsubscribe()
      client.clear()
    }
  })

  it.each(['query', 'mutation'] as const)('clears personal data on an expired cloud session from a %s', async (operation) => {
    const client = createAppQueryClient()
    client.setQueryData(authSessionOptions.queryKey, owner)
    client.setQueryData(['personal-note', 3], { text: 'private' })
    const rejectSession = () => Promise.reject(new ApiRequestError('expired', 401, 'UNAUTHENTICATED'))
    const failedRequest = operation === 'query'
      ? client.fetchQuery({ queryKey: ['review'], queryFn: rejectSession })
      : client.getMutationCache().build(client, { mutationFn: rejectSession }).execute(undefined)

    await expect(failedRequest).rejects.toMatchObject({ status: 401 })
    expect(client.getQueryData(authSessionOptions.queryKey)).toMatchObject({ authenticated: false, mode: 'CLOUD', email: null })
    expect(client.getQueryData(['personal-note', 3])).toBeUndefined()
    client.clear()
  })

  it.each([
    { mode: 'CLOUD', status: 403, code: 'ACCESS_DENIED' },
    { mode: 'LOCAL', status: 401, code: 'UNAUTHENTICATED' },
  ] as const)('preserves the $mode session after $status $code', async ({ mode, status, code }) => {
    const client = createAppQueryClient()
    const session = { ...owner, mode }
    client.setQueryData(authSessionOptions.queryKey, session)

    await expect(client.fetchQuery({
      queryKey: ['review'],
      queryFn: () => Promise.reject(new ApiRequestError('rejected', status, code)),
    })).rejects.toMatchObject({ status })
    expect(client.getQueryData(authSessionOptions.queryKey)).toEqual(session)
    client.clear()
  })
})
