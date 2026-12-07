/** Compare only valid release identities; unknown data is not proof of a matching release. */
const shaPattern = /^[0-9a-f]{40}$/i
const releaseCheckTimeoutMs = 5_000

function compareReleaseIdentity(clientSha: string, response: unknown): boolean | undefined {
  if (!shaPattern.test(clientSha) || !response || typeof response !== 'object') return undefined
  const remoteSha = (response as { sourceSha?: unknown }).sourceSha
  if (typeof remoteSha !== 'string' || !shaPattern.test(remoteSha)) return undefined
  return remoteSha.toLowerCase() !== clientSha.toLowerCase()
}

export function isReleaseMismatch(clientSha: string, response: unknown): boolean {
  return compareReleaseIdentity(clientSha, response) === true
}

/**
 * A failed or malformed check must not erase previously confirmed release drift.
 * Coalesce route/focus/online checks while a request is in flight.
 */
export function createReleaseIdentityCheck(
  clientSha: string,
  onVerified: (mismatch: boolean) => void,
  fetchRelease: typeof fetch = (...args) => fetch(...args),
) {
  let pending: Promise<void> | undefined

  async function verify() {
    if (!shaPattern.test(clientSha)) return
    let mismatch: boolean | undefined
    try {
      const response = await fetchRelease(`/build-info.json?client=${encodeURIComponent(clientSha)}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(releaseCheckTimeoutMs),
      })
      if (!response.ok) return
      mismatch = compareReleaseIdentity(clientSha, await response.json())
    } catch {
      // Network, timeout and malformed responses do not establish a release identity.
      return
    }
    if (mismatch !== undefined) onVerified(mismatch)
  }

  return () => {
    if (!pending) {
      pending = verify().finally(() => { pending = undefined })
    }
    return pending
  }
}
