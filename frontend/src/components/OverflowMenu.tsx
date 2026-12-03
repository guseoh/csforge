import { useEffect, useRef, type ReactNode } from 'react'

export function OverflowMenu({
  label = '추가 작업',
  children,
}: {
  label?: string
  children: ReactNode
}) {
  const detailsRef = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      const details = detailsRef.current
      if (!details?.open) return
      if (!details.contains(event.target as Node)) {
        details.open = false
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      const details = detailsRef.current
      if (!details?.open) return
      if (event.key === 'Escape') {
        details.open = false
        details.querySelector('summary')?.focus()
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  return (
    <details className="overflow-menu" ref={detailsRef}>
      <summary className="overflow-menu-trigger" aria-label={label} title={label}>
        <span aria-hidden="true">⋯</span>
      </summary>
      <div className="overflow-menu-panel" role="menu">
        {children}
      </div>
    </details>
  )
}
