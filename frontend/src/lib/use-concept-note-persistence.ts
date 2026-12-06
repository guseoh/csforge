import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { clearAppUpdateSafetySignal, setAppUpdateSafetySignal } from './app-update-safety'
import { getSessionGeneration } from './session-generation'
import { savePersonalNote, type ConceptDetail } from './learning-api'
import {
  conceptNoteDraftKey,
  reconcileConceptNoteSave,
} from './concept-note-persistence'
import {
  beginNoteSaveRevision,
  enqueueLatestNoteSave,
  hasPendingNoteSave,
  isLatestNoteSaveRevision,
  selectRecoverableNote,
} from './note-save-coordinator'

type NoteState = 'saved' | 'saving' | 'error'

export function useConceptNotePersistence(conceptId: number, serverContent: string) {
  const queryClient = useQueryClient()
  const generation = useRef(getSessionGeneration()).current
  const draftKey = conceptNoteDraftKey(conceptId)
  const saveKey = `concept:${conceptId}`
  const [initial] = useState(() => selectRecoverableNote(
    serverContent,
    typeof window === 'undefined' ? null : window.localStorage.getItem(draftKey),
    hasPendingNoteSave(saveKey),
  ))
  const [noteContent, setNoteContent] = useState(initial.content)
  const [noteState, setNoteState] = useState<NoteState>(initial.dirty ? 'saving' : 'saved')
  const noteRef = useRef(initial.content)
  const savedRef = useRef(serverContent)
  const dirtyRef = useRef(initial.dirty)
  const savingRef = useRef(false)
  const mountedRef = useRef(true)
  const pageHidingRef = useRef(false)
  const timerRef = useRef<number | undefined>(undefined)
  const revisionRef = useRef(0)
  const saveRef = useRef<() => void>(() => {})
  const scheduleRef = useRef<() => void>(() => {})
  const initializedRef = useRef(false)

  useEffect(() => {
    const signalKey = `concept-note:${conceptId}`
    setAppUpdateSafetySignal(signalKey, {
      noteDirty: noteState === 'saved' ? 0 : 1,
      notePending: noteState === 'saving' ? 1 : 0,
    })
    return () => clearAppUpdateSafetySignal(signalKey)
  }, [conceptId, noteState])

  saveRef.current = () => {
    if (generation !== getSessionGeneration()) return
    const content = noteRef.current
    const revision = revisionRef.current
    if (!dirtyRef.current || savingRef.current || revision === 0) return
    if (content === savedRef.current && !hasPendingNoteSave(saveKey)) {
      dirtyRef.current = false
      if (window.localStorage.getItem(draftKey) === content) window.localStorage.removeItem(draftKey)
      if (mountedRef.current) setNoteState('saved')
      return
    }

    savingRef.current = true
    if (mountedRef.current) setNoteState('saving')
    let retry = false
    void enqueueLatestNoteSave(saveKey, revision, () => savePersonalNote(conceptId, content)).then((result) => {
      if (generation !== getSessionGeneration()) return
      if (result.status === 'superseded') {
        retry = dirtyRef.current && isLatestNoteSaveRevision(saveKey, revisionRef.current)
        return
      }

      const saved = result.value
      savedRef.current = saved.content
      queryClient.setQueryData<ConceptDetail>(['concept', conceptId], (current) =>
        current ? { ...current, personalNote: saved } : current,
      )
      const outcome = reconcileConceptNoteSave(noteRef.current, content, saved.content)
      if (outcome === 'saved') {
        dirtyRef.current = false
        if (window.localStorage.getItem(draftKey) === saved.content) window.localStorage.removeItem(draftKey)
        if (mountedRef.current) setNoteState('saved')
      } else if (outcome === 'retry') {
        retry = isLatestNoteSaveRevision(saveKey, revisionRef.current)
      } else if (mountedRef.current) {
        setNoteState('error')
      }
    }, () => {
      if (generation !== getSessionGeneration()) return
      if (revisionRef.current !== revision && isLatestNoteSaveRevision(saveKey, revisionRef.current)) {
        retry = true
      } else if (isLatestNoteSaveRevision(saveKey, revision) && mountedRef.current) {
        setNoteState('error')
      }
    }).finally(() => {
      savingRef.current = false
      if (retry && generation === getSessionGeneration()) queueMicrotask(() => saveRef.current())
    })
  }

  scheduleRef.current = () => {
    if (timerRef.current !== undefined) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => {
      timerRef.current = undefined
      saveRef.current()
    }, 800)
  }

  useEffect(() => {
    if (initializedRef.current) return
    initializedRef.current = true
    revisionRef.current = beginNoteSaveRevision(saveKey)
    if (initial.dirty) scheduleRef.current()
    else if (window.localStorage.getItem(draftKey) === serverContent) window.localStorage.removeItem(draftKey)
  }, [draftKey, initial.dirty, saveKey, serverContent])

  useEffect(() => {
    if (dirtyRef.current || savingRef.current) return
    savedRef.current = serverContent
    if (noteRef.current === serverContent) return
    noteRef.current = serverContent
    setNoteContent(serverContent)
    setNoteState('saved')
  }, [serverContent])

  useEffect(() => {
    mountedRef.current = true
    pageHidingRef.current = false
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        flushNote()
      }
    }
    const pagehide = () => {
      pageHidingRef.current = true
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current)
      timerRef.current = undefined
      if (generation !== getSessionGeneration() || !dirtyRef.current) return
      const content = noteRef.current
      const revision = revisionRef.current
      window.localStorage.setItem(draftKey, content)
      if (revision !== 0 && !hasPendingNoteSave(saveKey)) {
        void enqueueLatestNoteSave(
          saveKey,
          revision,
          () => savePersonalNote(conceptId, content, { keepalive: true }),
        ).catch(() => {})
      }
    }
    const pageshow = () => {
      pageHidingRef.current = false
      if (dirtyRef.current) saveRef.current()
    }
    window.addEventListener('keydown', shortcut)
    window.addEventListener('pagehide', pagehide)
    window.addEventListener('pageshow', pageshow)
    return () => {
      mountedRef.current = false
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current)
      if (!pageHidingRef.current) saveRef.current()
      window.removeEventListener('keydown', shortcut)
      window.removeEventListener('pagehide', pagehide)
      window.removeEventListener('pageshow', pageshow)
    }
  }, [conceptId, draftKey, generation, saveKey])

  const flushNote = () => {
    if (timerRef.current !== undefined) window.clearTimeout(timerRef.current)
    timerRef.current = undefined
    saveRef.current()
  }

  const updateNote = (content: string) => {
    revisionRef.current = beginNoteSaveRevision(saveKey)
    noteRef.current = content
    window.localStorage.setItem(draftKey, content)
    setNoteContent(content)
    if (content === savedRef.current && !savingRef.current && !hasPendingNoteSave(saveKey)) {
      dirtyRef.current = false
      window.localStorage.removeItem(draftKey)
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current)
      timerRef.current = undefined
      setNoteState('saved')
      return
    }
    dirtyRef.current = true
    setNoteState('saving')
    scheduleRef.current()
  }

  return { noteContent, noteState, updateNote, flushNote }
}
