import { getSessionGeneration, requireCurrentSession, SessionChangedError } from './session-generation'

export class ApiRequestError extends Error {
  readonly status: number
  readonly code: string | null

  constructor(message: string, status: number, code: string | null = null) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
    this.code = code
  }
}

const READ_TIMEOUT_MS = 12_000

/** Bound read requests only; a write timeout cannot tell whether the server committed. */
function readRequestSignal(input: RequestInfo | URL, init?: RequestInit) {
  const source = input instanceof Request ? input : undefined
  const method = (init?.method ?? source?.method ?? 'GET').toUpperCase()
  const callerSignal = init?.signal ?? source?.signal
  if (method !== 'GET' && method !== 'HEAD') return callerSignal
  if (callerSignal) return callerSignal
  return AbortSignal.timeout(READ_TIMEOUT_MS)
}

let privateRequestSession: { isConfirmed: () => boolean; onExpired: () => void } | undefined

export function setPrivateRequestSession(session: typeof privateRequestSession) {
  privateRequestSession = session
}

export async function request<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const session = privateRequestSession && isPrivateApi(input) ? privateRequestSession : undefined
  const generation = getSessionGeneration()
  if (session && !session.isConfirmed()) throw new SessionChangedError()

  const headers = new Headers(init?.headers)
  headers.set('Accept', 'application/json')
  if (isStateChangingMethod(init?.method)) {
    const csrfToken = readCookie('XSRF-TOKEN')
    if (csrfToken && !headers.has('X-XSRF-TOKEN')) {
      headers.set('X-XSRF-TOKEN', csrfToken)
    }
  }
  const response = await fetch(input, {
    ...init,
    credentials: init?.credentials ?? 'same-origin',
    headers,
    signal: readRequestSignal(input, init),
  })
  if (session) requireCurrentSession(generation)
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string; code?: string } | null
    if (session) {
      requireCurrentSession(generation)
      if (response.status === 401 && body?.code === 'UNAUTHENTICATED') session.onExpired()
    }
    throw new ApiRequestError(body?.message ?? '요청을 처리하지 못했습니다.', response.status, body?.code ?? null)
  }
  if (response.status === 204) return null as T
  const body: T = await response.json()
  if (session) requireCurrentSession(generation)
  return body
}

function isPrivateApi(input: RequestInfo | URL) {
  const origin = typeof window === 'undefined' ? 'http://localhost' : window.location.origin
  const { origin: target, pathname } = new URL(typeof input === 'string' || input instanceof URL ? input : input.url, origin)
  return target === origin && pathname.startsWith('/api/')
    && !pathname.startsWith('/api/auth/') && !pathname.startsWith('/api/public/')
}

function isStateChangingMethod(method: string | undefined) {
  return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method?.toUpperCase() ?? 'GET')
}

function readCookie(name: string) {
  if (typeof document === 'undefined') return null
  const cookie = document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(`${name}=`))
  if (!cookie) return null
  return decodeURIComponent(cookie.slice(name.length + 1))
}
