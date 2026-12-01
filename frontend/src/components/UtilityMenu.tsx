import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ThemeControl } from './ThemeControl'

type UtilityMenuProps = {
  children: ReactNode
  open: boolean
  onToggle: () => void
  onClose: () => void
}

export function UtilityMenu({ children, open, onToggle, onClose }: UtilityMenuProps) {
  return (
    <div className="utility-menu" data-header-popover="utility">
      <button
        className="utility-menu-trigger"
        id="utility-menu-trigger"
        type="button"
        aria-label="설정 및 계정 메뉴"
        title="설정 및 계정"
        aria-expanded={open}
        aria-controls="utility-menu-panel"
        onClick={onToggle}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="5" cy="12" r="1.6" />
          <circle cx="12" cy="12" r="1.6" />
          <circle cx="19" cy="12" r="1.6" />
        </svg>
      </button>
      <div className="utility-menu-panel" id="utility-menu-panel" hidden={!open}>
        <Link className="utility-menu-link" to="/settings/import" onClick={onClose}>콘텐츠 가져오기</Link>
        <div className="utility-menu-theme">
          <span>테마 선택</span>
          <ThemeControl />
        </div>
        {children}
      </div>
    </div>
  )
}
