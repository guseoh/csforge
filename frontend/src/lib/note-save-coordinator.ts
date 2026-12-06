import { getSessionGeneration } from './session-generation'

let nextRevision = 0
const latestRevisionByKey = new Map<string, number>()
const pendingSaves = new Map<string, Promise<unknown>>()

export function selectRecoverableNote(serverContent: string, draft: string | null, hasPendingSave: boolean) {
  if (draft !== null && (draft !== serverContent || hasPendingSave)) return { content: draft, dirty: true }
  return { content: serverContent, dirty: false }
}

export function beginNoteSaveRevision(key: string) {
  const revision = ++nextRevision
  latestRevisionByKey.set(key, revision)
  return revision
}

export function isLatestNoteSaveRevision(key: string, revision: number) {
  return latestRevisionByKey.get(key) === revision
}

export function hasPendingNoteSave(key: string) {
  return pendingSaves.has(key)
}

export type NoteSaveResult<T> =
  | { status: 'saved'; value: T }
  | { status: 'superseded' }

export function enqueueLatestNoteSave<T>(
  key: string,
  revision: number,
  save: () => Promise<T>,
): Promise<NoteSaveResult<T>> {
  const generation = getSessionGeneration()
  const run = async (): Promise<NoteSaveResult<T>> => {
    if (generation !== getSessionGeneration() || !isLatestNoteSaveRevision(key, revision)) return { status: 'superseded' }
    const value = await save()
    if (generation !== getSessionGeneration() || !isLatestNoteSaveRevision(key, revision)) return { status: 'superseded' }
    return { status: 'saved', value }
  }
  const previous = pendingSaves.get(key)
  const task = previous ? previous.catch(() => {}).then(run) : run()
  pendingSaves.set(key, task)
  const clear = () => {
    if (pendingSaves.get(key) === task) pendingSaves.delete(key)
  }
  void task.then(clear, clear)
  return task
}
