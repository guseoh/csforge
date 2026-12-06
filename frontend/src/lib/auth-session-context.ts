import { createContext, useContext } from 'react'
import type { AuthSession } from './auth-api'

type SessionState =
  | { status: 'checking' | 'error'; session: undefined }
  | { status: 'authenticated' | 'anonymous'; session: AuthSession }

type SessionContextValue = SessionState & { retry: () => void; retrying: boolean }

export const AuthSessionContext = createContext<SessionContextValue | null>(null)

export function useAuthSession() {
  const session = useContext(AuthSessionContext)
  if (!session) throw new Error('AuthSessionContext must be provided before rendering session-dependent UI')
  return session
}
