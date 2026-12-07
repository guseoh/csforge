import { describe, expect, it, vi } from 'vitest'
import { createReleaseIdentityCheck, isReleaseMismatch } from './release-identity'

const current = '9be62d0444ac3f8105159d320b7c9691d06fa44c'
const previous = '8fa2fa44' + '0'.repeat(32)

describe('PWA release identity', () => {
  it('identifies a stale frontend against the deployed build identity', () => {
    expect(isReleaseMismatch(previous, { sourceSha: current })).toBe(true)
    expect(isReleaseMismatch(current, { sourceSha: current })).toBe(false)
  })

  it('does not mistake offline, local or malformed responses for version drift', () => {
    expect(isReleaseMismatch('UNKNOWN', { sourceSha: current })).toBe(false)
    expect(isReleaseMismatch(current, { sourceSha: 'UNKNOWN' })).toBe(false)
    expect(isReleaseMismatch(current, null)).toBe(false)
    expect(isReleaseMismatch(current, { error: 'unavailable' })).toBe(false)
  })
})

describe('release identity recovery checks', () => {
  const response = (sourceSha: string) => Response.json({ sourceSha })

  it('shares one in-flight check and allows a new check after completion', async () => {
    let resolveResponse!: (response: Response) => void
    const fetchRelease = vi.fn<typeof fetch>()
      .mockImplementationOnce(() => new Promise(resolve => { resolveResponse = resolve }))
      .mockResolvedValueOnce(response(current))
    const onVerified = vi.fn()
    const check = createReleaseIdentityCheck(current, onVerified, fetchRelease)

    const first = check()
    expect(check()).toBe(first)
    expect(fetchRelease).toHaveBeenCalledOnce()
    expect(fetchRelease).toHaveBeenCalledWith(
      `/build-info.json?client=${current}`,
      expect.objectContaining({ cache: 'no-store', signal: expect.any(AbortSignal) }),
    )
    resolveResponse(response(previous))
    await first
    expect(onVerified).toHaveBeenCalledExactlyOnceWith(true)

    await check()
    expect(fetchRelease).toHaveBeenCalledTimes(2)
    expect(onVerified.mock.calls).toEqual([[true], [false]])
  })

  it('does not clear verified mismatch on failure, invalid JSON or unknown identity', async () => {
    const fetchRelease = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response(previous))
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockRejectedValueOnce(new DOMException('timed out', 'TimeoutError'))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response('<html>not JSON</html>'))
      .mockResolvedValueOnce(response('UNKNOWN'))
      .mockResolvedValueOnce(response(current))
    const onVerified = vi.fn()
    const check = createReleaseIdentityCheck(current, onVerified, fetchRelease)

    for (let i = 0; i < 6; i++) await check()
    expect(onVerified.mock.calls).toEqual([[true]])
    await check()
    expect(onVerified.mock.calls).toEqual([[true], [false]])
  })

  it('does not request a release identity for an unidentified local build', async () => {
    const fetchRelease = vi.fn<typeof fetch>()
    const onVerified = vi.fn()
    await createReleaseIdentityCheck('UNKNOWN', onVerified, fetchRelease)()
    expect(fetchRelease).not.toHaveBeenCalled()
    expect(onVerified).not.toHaveBeenCalled()
  })
})
