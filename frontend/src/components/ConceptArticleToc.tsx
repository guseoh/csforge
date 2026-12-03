import { useEffect, useRef, useState } from 'react'

type TocHeading = {
  id: string
  label: string
  level: 2 | 3
}

export type ArticleTocProps = {
  headings: TocHeading[]
  activeId: string
  onNavigate: (id: string) => void
}

export function useConceptArticleToc(conceptId: number, contentMarkdown: string) {
  const [headings, setHeadings] = useState<TocHeading[]>([])
  const [activeId, setActiveId] = useState('')

  useEffect(() => {
    const articleHeadings = Array.from(
      document.querySelectorAll<HTMLElement>('.concept-reading-content h2, .concept-reading-content h3'),
    )
    // The outline lists the article's own sections; learning tools sit in the finish panel and drawers.
    const mapped = articleHeadings.map((heading, index): TocHeading => {
      const id = 'concept-' + conceptId + '-section-' + (index + 1)
      heading.id = id
      heading.tabIndex = -1
      return {
        id,
        label: heading.textContent?.trim() || '섹션 ' + (index + 1),
        level: heading.tagName === 'H3' ? 3 : 2,
      }
    })
    const targets = articleHeadings
    const items = mapped
    setHeadings(items)

    let pendingFrame = 0
    const syncActiveSection = () => {
      pendingFrame = 0
      let current = targets[0]?.id ?? ''
      for (const target of targets) {
        if (target.getBoundingClientRect().top <= 132) current = target.id
        else break
      }
      setActiveId(current)
    }
    const scheduleSync = () => {
      if (!pendingFrame) pendingFrame = window.requestAnimationFrame(syncActiveSection)
    }
    const syncHash = () => {
      const hash = window.location.hash.slice(1)
      if (targets.some((target) => target.id === hash)) {
        setActiveId(hash)
        document.getElementById(hash)?.scrollIntoView({ block: 'start' })
      } else {
        scheduleSync()
      }
    }
    window.addEventListener('scroll', scheduleSync, { passive: true })
    window.addEventListener('resize', scheduleSync)
    window.addEventListener('hashchange', syncHash)
    const initialFrame = window.requestAnimationFrame(syncHash)

    return () => {
      window.cancelAnimationFrame(initialFrame)
      if (pendingFrame) window.cancelAnimationFrame(pendingFrame)
      window.removeEventListener('scroll', scheduleSync)
      window.removeEventListener('resize', scheduleSync)
      window.removeEventListener('hashchange', syncHash)
    }
  }, [conceptId, contentMarkdown])

  const navigateToHeading = (id: string) => {
    setActiveId(id)
    window.requestAnimationFrame(() => document.getElementById(id)?.focus({ preventScroll: true }))
  }

  return { headings, activeId, navigateToHeading }
}

export function ConceptReadingProgress({ conceptId }: { conceptId: number }) {
  const indicator = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const article = document.getElementById('concept-reading-start')
    if (!article) return
    const update = () => {
      const { top, height } = article.getBoundingClientRect()
      const progress = Math.max(0, Math.min(1, (120 - top) / Math.max(1, height - 120)))
      if (indicator.current) indicator.current.style.transform = `scaleX(${progress})`
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(article)
    window.addEventListener('scroll', update, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', update)
    }
  }, [conceptId])

  return <div className="concept-reading-progress" aria-hidden="true"><span ref={indicator} /></div>
}

export function ConceptArticleToc({ headings, activeId, onNavigate }: ArticleTocProps) {
  // A single section needs no outline column; the article then takes the centered reading width.
  if (headings.length < 2) return null
  return (
    <aside className="concept-toc concept-toc-desktop" aria-label="이 글의 목차">
      <p className="concept-toc-title">이 글에서</p>
      <nav>
        {headings.map((heading) => (
          <div key={heading.id}>
          <a
            className={(heading.level === 3 ? 'toc-level-3' : 'toc-level-2') + (activeId === heading.id ? ' active' : '')}
            href={'#' + heading.id}
            key={heading.id}
            aria-current={activeId === heading.id ? 'location' : undefined}
            onClick={() => onNavigate(heading.id)}
          >
            {heading.label}
          </a>
          </div>
        ))}
      </nav>
    </aside>
  )
}

export function CompactConceptArticleToc({ headings, activeId, onNavigate }: ArticleTocProps) {
  if (headings.length === 0) return null
  return (
    <details className="concept-toc-compact">
      <summary>이 글의 목차 <span>{headings.length}개 섹션 <span className="disclosure-chevron" aria-hidden="true" /></span></summary>
      <nav aria-label="이 글의 목차">
        {headings.map((heading) => (
          <a
            className={(heading.level === 3 ? 'toc-level-3' : 'toc-level-2') + (activeId === heading.id ? ' active' : '')}
            href={'#' + heading.id}
            key={heading.id}
            aria-current={activeId === heading.id ? 'location' : undefined}
            onClick={() => onNavigate(heading.id)}
          >
            {heading.label}
          </a>
        ))}
      </nav>
    </details>
  )
}
