import { request } from './http'

export type AuthSession = {
  authenticated: boolean
  mode: 'LOCAL' | 'CLOUD'
  email: string | null
  /** Masked email of a signed-in Google account that is not allowed for this deployment. */
  deniedAccount?: string | null
}

const SESSION_TIMEOUT_MS = 8_000

export function getAuthSession() {
  return request<AuthSession>('/api/auth/session', { cache: 'no-store', signal: AbortSignal.timeout(SESSION_TIMEOUT_MS) })
}

export function logout() {
  return request<void>('/api/auth/logout', { method: 'POST' })
}

/** `selectAccount` asks Google for the account chooser instead of silently reusing the denied account. */
export function startGoogleLogin(options: { selectAccount?: boolean } = {}) {
  window.location.assign(options.selectAccount ? '/oauth2/authorization/google?select_account' : '/oauth2/authorization/google')
}
