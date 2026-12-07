import { afterEach, describe, expect, it, vi } from 'vitest'
import { getAuthSession, parseAuthSession } from './auth-api'

afterEach(() => vi.unstubAllGlobals())

describe('auth session response contract', () => {
  it.each([
    { authenticated: true, mode: 'LOCAL', email: null },
    { authenticated: true, mode: 'CLOUD', email: 'owner@example.test', deniedAccount: null },
    { authenticated: false, mode: 'CLOUD', email: null },
    { authenticated: false, mode: 'CLOUD', email: null, deniedAccount: 'o••••@example.test' },
  ])('accepts a valid session: %j', session => {
    expect(parseAuthSession(session)).toEqual(session)
  })

  it.each([
    null, [], {}, { authenticated: 'false', mode: 'CLOUD', email: null },
    { authenticated: true, mode: 'UNKNOWN', email: null },
    { authenticated: true, mode: 'CLOUD', email: null },
    { authenticated: true, mode: 'CLOUD', email: ' ' },
    { authenticated: true, mode: 'CLOUD', email: 'owner@example.test', deniedAccount: 'denied' },
    { authenticated: false, mode: 'CLOUD', email: 'owner@example.test' },
    { authenticated: false, mode: 'LOCAL', email: null },
    { authenticated: true, mode: 'LOCAL', email: 'owner@example.test' },
    { authenticated: false, mode: 'CLOUD', email: null, deniedAccount: 42 },
  ])('rejects malformed session data: %j', session => {
    expect(() => parseAuthSession(session)).toThrow('Invalid auth session response')
  })

  it('rejects HTTP 200 with a non-boolean authenticated field', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ authenticated: 'false', mode: 'CLOUD', email: null })))
    await expect(getAuthSession()).rejects.toThrow('Invalid auth session response')
  })
})
