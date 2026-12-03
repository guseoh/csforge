import { useEffect, useRef, type ReactNode } from 'react'

/**
 * Side panel on a native modal dialog: Escape and the backdrop close it, focus moves in and returns to the opener.
 * Used for the concept's topic contents and personal note so the reading column keeps its width.
 */
export function Drawer({ open, onClose, title, titleId, side = 'right', children }: {
  open: boolean
  onClose: () => void
  title: string
  titleId: string
  side?: 'left' | 'right'
  children: ReactNode
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
      dialog.showModal()
      dialog.querySelector<HTMLElement>('[data-autofocus], textarea, a[href], button:not(.drawer-close)')?.focus()
      return () => { if (dialog.open) dialog.close(); opener?.focus() }
    }
    if (!open && dialog.open) dialog.close()
    return undefined
  }, [open])

  return (
    <dialog ref={dialogRef} className={`drawer drawer-${side}`} aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="drawer-panel">
        <header className="drawer-header">
          <h2 id={titleId}>{title}</h2>
          <button className="text-button drawer-close" type="button" aria-label={`${title} 닫기`} onClick={onClose}>×</button>
        </header>
        <div className="drawer-body">{open && children}</div>
      </div>
    </dialog>
  )
}
