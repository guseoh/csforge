import { afterEach, describe, expect, it, vi } from 'vitest'
import { request } from './http'

describe('공통 HTTP 요청 계층', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('state-changing request에 쿠키 CSRF 토큰을 헤더로 전달한다', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('document', { cookie: 'XSRF-TOKEN=csrf%2Btoken' })

    await request<void>('/api/concepts/1/view', { method: 'POST' })

    const init = fetchMock.mock.calls[0][1] as RequestInit
    expect((init.headers as Headers).get('X-XSRF-TOKEN')).toBe('csrf+token')
    expect(init.credentials).toBe('same-origin')
  })
  it('sets a bounded signal for reads without a caller signal', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)
    await request('/api/public/concepts/1')
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal)
  })

  it('preserves the existing auth deadline or caller cancellation signal', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)
    const controller = new AbortController()
    await request('/api/auth/session', { signal: controller.signal })
    expect(fetchMock.mock.calls[0][1].signal).toBe(controller.signal)
  })

  it('does not impose a read deadline or replay a write when the outcome is unknown', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('network lost'))
    vi.stubGlobal('fetch', fetchMock)
    await expect(request('/api/quizzes/1/submit', { method: 'POST' })).rejects.toThrow('network lost')
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(fetchMock.mock.calls[0][1].signal).toBeUndefined()
  })
})
