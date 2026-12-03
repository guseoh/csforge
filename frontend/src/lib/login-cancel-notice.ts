const LOGIN_CANCELLED_KEY = 'csforge.login-cancelled.v1'

/** Remembers, across the redirect back from /login, that the learner cancelled Google sign-in. */
export function markLoginCancelled() {
  try {
    sessionStorage.setItem(LOGIN_CANCELLED_KEY, '1')
  } catch {
    // The notice is optional; returning to the page matters more.
  }
}

/** Returns true once after a cancelled sign-in and clears the flag. */
export function consumeLoginCancelled() {
  try {
    const cancelled = sessionStorage.getItem(LOGIN_CANCELLED_KEY) === '1'
    sessionStorage.removeItem(LOGIN_CANCELLED_KEY)
    return cancelled
  } catch {
    return false
  }
}
