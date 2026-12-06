import { focusManager, onlineManager, QueryObserver } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAppQueryClient, shouldRetryRead } from './app-query-client'
import { authSessionOptions, clearCloudSession, SESSION_STALE_MS } from './auth-session'
import { ApiRequestError, setPrivateRequestSession } from './http'
import { savePersonalNote } from './learning-api'
import { saveQuizAnswer, saveQuizPosition } from './quiz-api'
import { getSearchStatus } from './search-api'
import { SessionChangedError } from './session-generation'

const owner = { authenticated: true, mode: 'CLOUD', email: 'owner@example.test' } as const
const guest = { authenticated: false, mode: 'CLOUD', email: null } as const
const denied = { ...guest, deniedAccount: 'o***@example.test' }
const noteDraft = { text: 'private' }
const answer = { answerText: 'draft', selectedChoiceKey: null, reviewNeeded: false }

function expiredResponse() {
  return Response.json({ code: 'UNAUTHENTICATED' }, { status: 401 })
}

afterEach(() => {
  setPrivateRequestSession(undefined)
  vi.unstubAllGlobals()
})

describe('app session query', () => {
  it('shares the startup request with the observer and reuses the resolved session while fresh', async () => {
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

  it.each([
    { restart: 'focus', transition: (active: boolean) => focusManager.setFocused(active), initial: owner, next: guest },
    { restart: 'focus', transition: (active: boolean) => focusManager.setFocused(active), initial: guest, next: owner },
    { restart: 'reconnect', transition: (active: boolean) => onlineManager.setOnline(active), initial: owner, next: denied },
  ])('rechecks a stale cloud session on $restart from $initial to $next', async ({ transition, initial, next }) => {
    const fetchSession = vi.fn(() => Promise.resolve(Response.json(next)))
    vi.stubGlobal('fetch', fetchSession)
    const client = createAppQueryClient()
    client.mount()
    client.setQueryData(authSessionOptions.queryKey, initial)
    if (initial.authenticated) client.setQueryData(['personal-note', 3], noteDraft)
    const observer = new QueryObserver(client, authSessionOptions)
    const unsubscribe = observer.subscribe(() => {})

    try {
      transition(false)
      transition(true)
      await Promise.resolve()
      expect(fetchSession).not.toHaveBeenCalled()

      client.setQueryData(authSessionOptions.queryKey, initial, { updatedAt: Date.now() - SESSION_STALE_MS - 1 })
      transition(false)
      transition(true)
      await vi.waitFor(() => expect(observer.getCurrentResult().data).toEqual(next))
      expect(fetchSession).toHaveBeenCalledTimes(1)
      if (!next.authenticated) expect(client.getQueryData(['personal-note', 3])).toBeUndefined()
    } finally {
      unsubscribe()
      client.unmount()
      client.clear()
      transition(true)
    }
  })

  it('keeps a failed recheck separate from anonymous, purges personal queries, and allows retry', async () => {
    const fetchSession = vi.fn()
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce(Response.json(owner))
    vi.stubGlobal('fetch', fetchSession)
    const client = createAppQueryClient()
    client.setQueryData(authSessionOptions.queryKey, owner)
    client.setQueryData(['personal-note', 3], noteDraft)
    const observer = new QueryObserver(client, authSessionOptions)
    const unsubscribe = observer.subscribe(() => {})

    try {
      await observer.refetch()
      expect(observer.getCurrentResult().isError).toBe(true)
      expect(client.getQueryData(['personal-note', 3])).toBeUndefined()
      await expect(savePersonalNote(3, 'draft')).rejects.toBeInstanceOf(SessionChangedError)
      expect(fetchSession).toHaveBeenCalledTimes(1)

      await observer.refetch()
      expect(observer.getCurrentResult().data).toEqual(owner)
      expect(fetchSession).toHaveBeenCalledTimes(2)
    } finally {
      unsubscribe()
      client.clear()
    }
  })

  it.each([
    { name: 'direct personal note save', send: () => savePersonalNote(3, 'draft') },
    { name: 'direct quiz answer save', send: () => saveQuizAnswer(41, 9, answer) },
    { name: 'direct quiz position save', send: () => saveQuizPosition(41, 2) },
    { name: 'search', send: () => getSearchStatus() },
  ])('expires the owner account from a 401 on $name', async ({ send }) => {
    vi.stubGlobal('fetch', vi.fn(async () => expiredResponse()))
    const client = createAppQueryClient()
    client.setQueryData(authSessionOptions.queryKey, owner)
    client.setQueryData(['personal-note', 3], noteDraft)

    await expect(send()).rejects.toMatchObject({ status: 401 })
    expect(client.getQueryData(authSessionOptions.queryKey)).toMatchObject(guest)
    expect(client.getQueryData(['personal-note', 3])).toBeUndefined()
    client.clear()
  })

  it.each([
    { mode: 'CLOUD', status: 403, code: 'ACCESS_DENIED', publicOnly: false },
    { mode: 'LOCAL', status: 401, code: 'UNAUTHENTICATED', publicOnly: false },
    { mode: 'CLOUD', status: 401, code: 'UNAUTHENTICATED', publicOnly: true },
  ] as const)('preserves the $mode session after $status $code (public $publicOnly)', async ({ mode, status, code, publicOnly }) => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ code }, { status })))
    const client = createAppQueryClient()
    const session = { ...owner, mode }
    client.setQueryData(authSessionOptions.queryKey, session)

    await expect(getSearchStatus(publicOnly)).rejects.toMatchObject({ status })
    expect(client.getQueryData(authSessionOptions.queryKey)).toEqual(session)
    client.clear()
  })

  it.each([204, 401])('ignores a late private %s from the previous session after logout and re-login', async (status) => {
    let finish!: (response: Response) => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => { finish = resolve })))
    const client = createAppQueryClient()
    client.setQueryData(authSessionOptions.queryKey, owner)

    const pending = saveQuizPosition(41, 2)
    clearCloudSession(client)
    client.setQueryData(authSessionOptions.queryKey, owner)
    finish(status === 401 ? expiredResponse() : new Response(null, { status }))

    await expect(pending).rejects.toBeInstanceOf(SessionChangedError)
    expect(client.getQueryData(authSessionOptions.queryKey)).toEqual(owner)
    client.clear()
  })

  it('does not restore the owner from a recheck that started before logout', async () => {
    let finish!: (response: Response) => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => { finish = resolve })))
    const client = createAppQueryClient()
    client.setQueryData(authSessionOptions.queryKey, owner, { updatedAt: Date.now() - SESSION_STALE_MS - 1 })
    const pending = client.prefetchQuery(authSessionOptions)

    clearCloudSession(client)
    finish(Response.json(owner))
    await pending

    expect(client.getQueryData(authSessionOptions.queryKey)).toMatchObject(guest)
    client.clear()
  })
})

describe('read retry policy', () => {
  it.each([400, 401, 403, 404, 405, 406, 409, 422, 429])('does not retry HTTP %s', status => {
    expect(shouldRetryRead(0, new ApiRequestError('failed', status))).toBe(false)
  })

  it.each([408, 500, 502, 503, 504])('retries transient HTTP %s at most twice', status => {
    const error = new ApiRequestError('failed', status)
    expect(shouldRetryRead(0, error)).toBe(true)
    expect(shouldRetryRead(1, error)).toBe(true)
    expect(shouldRetryRead(2, error)).toBe(false)
  })

  it('distinguishes network failures and deadlines from cancellation and invalid JSON', () => {
    expect(shouldRetryRead(0, new TypeError('network'))).toBe(true)
    expect(shouldRetryRead(0, new DOMException('timeout', 'TimeoutError'))).toBe(true)
    expect(shouldRetryRead(0, new DOMException('cancelled', 'AbortError'))).toBe(false)
    expect(shouldRetryRead(0, new SyntaxError('invalid JSON'))).toBe(false)
    expect(shouldRetryRead(0, new SessionChangedError())).toBe(false)
  })

  it('leaves automatic mutation retry disabled', () => {
    const client = createAppQueryClient()
    expect(client.getDefaultOptions().mutations?.retry).toBe(false)
    client.clear()
  })
})
