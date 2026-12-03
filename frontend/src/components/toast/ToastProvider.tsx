import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react'

export type ToastTone = 'success' | 'error' | 'info'

interface ToastItem {
  id: number
  tone: ToastTone
  message: string
}

interface ToastContextValue {
  showToast: (tone: ToastTone, message: string) => void
  dismissToast: (id: number) => void
}

const MAX_TOASTS = 3
const TOAST_DURATION_MS = 3500
const ToastContext = createContext<ToastContextValue | null>(null)

export function keepLatestToasts(toasts: readonly ToastItem[], toast: ToastItem): ToastItem[] {
  return [...toasts, toast].slice(-MAX_TOASTS)
}

function Toast({ toast, dismiss }: { toast: ToastItem; dismiss: (id: number) => void }) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const remaining = useRef(TOAST_DURATION_MS)
  const paused = hovered || focused

  useEffect(() => {
    if (paused) return
    const started = performance.now()
    const timer = setTimeout(() => dismiss(toast.id), remaining.current)
    return () => {
      clearTimeout(timer)
      remaining.current = Math.max(0, remaining.current - (performance.now() - started))
    }
  }, [dismiss, paused, toast.id])

  return (
    <div
      className={`toast toast-${toast.tone}`}
      role={toast.tone === 'error' ? 'alert' : undefined}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false) }}
    >
      <span>{toast.message}</span>
      <button type="button" aria-label="알림 닫기" onClick={() => dismiss(toast.id)}>닫기</button>
    </div>
  )
}

export function ToastProvider({ children }: PropsWithChildren) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const nextId = useRef(0)

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const showToast = useCallback((tone: ToastTone, message: string) => {
    const toast = { id: ++nextId.current, tone, message }
    setToasts((current) => keepLatestToasts(current, toast))
  }, [])

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <div className="toast-region" aria-live="polite" aria-atomic="false">
        {toasts.map((toast) => <Toast key={toast.id} toast={toast} dismiss={dismissToast} />)}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used within ToastProvider')
  return context
}
