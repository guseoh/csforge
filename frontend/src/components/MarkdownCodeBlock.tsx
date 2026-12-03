import { isValidElement, useEffect, useRef, useState, type ReactNode } from 'react'

interface MarkdownCodeBlockProps {
  children: ReactNode
}

const LANGUAGE_LABELS: Record<string, string> = {
  asm: 'Assembly',
  java: 'Java',
  kotlin: 'Kotlin',
  kt: 'Kotlin',
  gradle: 'Gradle',
  groovy: 'Groovy',
  properties: 'Properties',
  dockerfile: 'Dockerfile',
  docker: 'Dockerfile',
  protobuf: 'Protobuf',
  proto: 'Protobuf',
  sql: 'SQL',
  bash: 'Bash',
  shell: 'Shell',
  sh: 'Shell',
  json: 'JSON',
  yaml: 'YAML',
  yml: 'YAML',
  http: 'HTTP',
  xml: 'XML',
  ts: 'TypeScript',
  typescript: 'TypeScript',
  js: 'JavaScript',
  javascript: 'JavaScript',
  c: 'C',
  cpp: 'C++',
  text: '텍스트',
  plaintext: '텍스트',
}

function plainText(value: ReactNode): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  if (Array.isArray(value)) return value.map(plainText).join('')
  if (isValidElement<{ children?: ReactNode }>(value)) return plainText(value.props.children)
  return ''
}

/** 코드 텍스트의 의미를 바꾸지 않고 복사·줄바꿈·가로 스크롤을 제공한다. */
export function MarkdownCodeBlock({ children }: MarkdownCodeBlockProps) {
  const [wrapped, setWrapped] = useState(false)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle')
  const resetTimerRef = useRef<number | null>(null)
  const code = Array.isArray(children) ? children[0] : children
  const codeClassName = isValidElement<{ className?: string }>(code) ? code.props.className : undefined
  const language = codeClassName?.match(/(?:^|\s)language-([\w-]+)/)?.[1]?.toLowerCase() ?? 'text'
  const label = LANGUAGE_LABELS[language] ?? '텍스트'
  const source = plainText(children).replace(/\n$/, '')

  useEffect(() => () => {
    if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current)
  }, [])

  async function copyCode() {
    if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current)
    try {
      await navigator.clipboard.writeText(source)
      setCopyState('copied')
      resetTimerRef.current = window.setTimeout(() => {
        setCopyState('idle')
        resetTimerRef.current = null
      }, 2000)
    } catch {
      setCopyState('error')
    }
  }

  return (
    <div className={'markdown-code-block' + (wrapped ? ' markdown-code-wrapped' : '')}>
      <div className="markdown-code-toolbar">
        <span className="markdown-code-language">{label}</span>
        <div className="markdown-code-actions">
          <button type="button" aria-pressed={wrapped} onClick={() => setWrapped(!wrapped)}>
            {wrapped ? '줄바꿈 해제' : '줄바꿈'}
          </button>
          <button className="markdown-code-copy" type="button" onClick={() => void copyCode()}>
            {copyState === 'copied' ? '복사됨 ✓' : copyState === 'error' ? '복사 재시도' : '코드 복사'}
          </button>
          <span className="markdown-code-feedback" role="status">
            {copyState === 'copied' ? '코드를 복사했어요.' : copyState === 'error' ? '코드를 직접 선택해 복사할 수 있습니다.' : ''}
          </span>
        </div>
      </div>
      <pre tabIndex={0} aria-label={label + ' 코드 블록, 가로 스크롤 가능'}>{children}</pre>
    </div>
  )
}
