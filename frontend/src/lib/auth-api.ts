import { request } from './http'

export type AuthSession = {
  authenticated: boolean
  mode: 'LOCAL' | 'CLOUD'
  email: string | null
  /** Masked email of a signed-in Google account that is not allowed for this deployment. */
  deniedAccount?: string | null
}

const SESSION_TIMEOUT_MS = 8_000

/** Reject an invalid session payload before it can grant access to the private UI. */
export function parseAuthSession(value: unknown): AuthSession {
  if (!value || typeof value !== 'object') throw new Error('Invalid auth session response')
  const { authenticated, mode, email, deniedAccount } = value as Record<string, unknown>
  if (typeof authenticated !== 'boolean'
    || (mode !== 'LOCAL' && mode !== 'CLOUD')
    || (email !== null && typeof email !== 'string')
    || (deniedAccount !== undefined && deniedAccount !== null && typeof deniedAccount !== 'string')
    || (mode === 'LOCAL' && (!authenticated || email !== null || deniedAccount != null))
    || (mode === 'CLOUD' && authenticated && (typeof email !== 'string' || !email.trim() || deniedAccount != null))
    || (mode === 'CLOUD' && !authenticated && email !== null)) {
    throw new Error('Invalid auth session response')
  }
  return { authenticated, mode, email, ...(deniedAccount !== undefined ? { deniedAccount } : {}) }
}

export async function getAuthSession() {
  const value = await request<unknown>('/api/auth/session', { cache: 'no-store', signal: AbortSignal.timeout(SESSION_TIMEOUT_MS) })
  return parseAuthSession(value)
}

export function logout() {
  return request<void>('/api/auth/logout', { method: 'POST' })
}

/** `selectAccount` asks Google for the account chooser instead of silently reusing the denied account. */
export function startGoogleLogin(options: { selectAccount?: boolean } = {}) {
  window.location.assign(options.selectAccount ? '/oauth2/authorization/google?select_account' : '/oauth2/authorization/google')
}
