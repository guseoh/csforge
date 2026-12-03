import { useState } from 'react'
import { MarkdownContent } from './MarkdownContent'
import type { QuizRubricItem } from '../lib/quiz-api'

export function RubricChecklist({
  rubric,
  interactive = true,
  title = '채점 기준 체크리스트',
}: {
  rubric: QuizRubricItem[]
  interactive?: boolean
  title?: string
}) {
  const [checked, setChecked] = useState<Record<string, boolean>>({})

  if (rubric.length === 0) return null

  const requiredItems = rubric.filter((item) => item.required)
  const checkedRequiredCount = requiredItems.filter((item) => checked[item.key]).length
  const allRequiredMet = requiredItems.length > 0 && checkedRequiredCount === requiredItems.length

  const toggle = (key: string) => {
    setChecked((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  return (
    <div className="rubric-checklist" aria-label={title}>
      <div className="rubric-checklist-head">
        <span className="eyebrow">{title}</span>
        {interactive && requiredItems.length > 0 && (
          <span className={`rubric-progress${allRequiredMet ? ' met' : ''}`}>
            필수 {checkedRequiredCount}/{requiredItems.length}
          </span>
        )}
      </div>
      <ul className="rubric-checklist-items">
        {rubric.map((item) => (
          <li className={`rubric-item${item.required ? ' required' : ' optional'}`} key={item.key}>
            {interactive ? (
              <label className="rubric-item-label">
                <input
                  type="checkbox"
                  checked={Boolean(checked[item.key])}
                  onChange={() => toggle(item.key)}
                />
                <span className="rubric-item-copy">
                  <MarkdownContent>{item.pointMarkdown}</MarkdownContent>
                </span>
                <span className={`rubric-badge${item.required ? ' is-required' : ''}`}>
                  {item.required ? '필수' : '참고'}
                </span>
              </label>
            ) : (
              <div className="rubric-item-static">
                <span className="rubric-item-copy">
                  <MarkdownContent>{item.pointMarkdown}</MarkdownContent>
                </span>
                <span className={`rubric-badge${item.required ? ' is-required' : ''}`}>
                  {item.required ? '필수' : '참고'}
                </span>
              </div>
            )}
          </li>
        ))}
      </ul>
      {interactive && allRequiredMet && (
        <p className="rubric-recommendation" role="status">
          필수 기준을 모두 충족했습니다 — ‘맞았어요’를 권장합니다. 최종 판정은 직접 확정하세요.
        </p>
      )}
    </div>
  )
}
