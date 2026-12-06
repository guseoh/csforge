let generation = 0

export class SessionChangedError extends Error {
  constructor() {
    super('인증 세션이 변경되었습니다.')
    this.name = 'SessionChangedError'
  }
}

export function getSessionGeneration() {
  return generation
}

export function advanceSessionGeneration() {
  generation += 1
}

export function requireCurrentSession(expected: number) {
  if (expected !== generation) throw new SessionChangedError()
}
