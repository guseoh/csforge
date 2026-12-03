import { useEffect, useRef } from 'react'
import type { LoginAction } from '../lib/login-action'
import { AuthPanel } from './AuthPanel'

/** 공개 화면에서 소유자 전용 기능을 눌렀을 때 그 기능 이름과 함께 로그인을 안내하는 대화상자다. */
export function LoginModal({ destination, action, deniedAccount, onClose }: {
  destination: string
  action?: LoginAction
  deniedAccount?: string | null
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const dialog = dialogRef.current
    dialog?.showModal()
    dialog?.querySelector<HTMLButtonElement>('.auth-google-button, .auth-primary')?.focus()
    return () => {
      dialog?.close()
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [])

  return <dialog ref={dialogRef} className="login-modal" aria-labelledby="login-modal-title"
    onKeyDown={(event) => {
      if (event.key !== 'Tab') return
      const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]'))
      const first = controls[0]
      const last = controls[controls.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }}
    onCancel={(event) => { event.preventDefault(); onClose() }}
    onClick={(event) => {
      if (event.target !== event.currentTarget) return
      const bounds = event.currentTarget.getBoundingClientRect()
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose()
    }}>
    <div className="auth-card">
      <button className="text-button login-modal-close" type="button" aria-label="로그인 닫기" onClick={onClose}>×</button>
      <AuthPanel
        variant={deniedAccount ? 'denied' : 'sign-in'}
        titleId="login-modal-title"
        headingLevel={2}
        action={action}
        destination={destination}
        deniedAccount={deniedAccount}
        onContinuePublic={onClose}
      />
    </div>
  </dialog>
}
