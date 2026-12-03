import { readdirSync, readFileSync, statSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MarkdownContent } from '../components/MarkdownContent'

const contentRoot = new URL('../../../content/', import.meta.url)

type CanonicalQuestion = {
  contentKey: string
  promptMarkdown?: string
  explanationMarkdown?: string
  modelAnswer?: string
  choices?: { key: string; content: string; rationaleMarkdown?: string }[]
}

function canonicalQuestions(): CanonicalQuestion[] {
  const questions: CanonicalQuestion[] = []
  for (const area of readdirSync(contentRoot)) {
    if (!statSync(new URL(area, contentRoot)).isDirectory()) continue
    const areaUrl = new URL(`${area}/`, contentRoot)
    for (const topic of readdirSync(areaUrl)) {
      const file = new URL(`${topic}/questions.json`, areaUrl)
      try {
        questions.push(...(JSON.parse(readFileSync(file, 'utf8')) as CanonicalQuestion[]))
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT' && (error as NodeJS.ErrnoException).code !== 'ENOTDIR') throw error
      }
    }
  }
  return questions
}

/** Rendered text outside code that still shows a Markdown strong delimiter. */
function literalStrongOutsideCode(markdown: string) {
  const html = renderToStaticMarkup(<MarkdownContent>{markdown}</MarkdownContent>)
  return html.replace(/<pre[\s\S]*?<\/pre>/g, '').replace(/<code[\s\S]*?<\/code>/g, '').includes('**')
}

describe('canonical question emphasis', () => {
  it('renders every question prompt, choice, rationale, explanation and model answer without literal **', () => {
    const questions = canonicalQuestions()
    expect(questions.length).toBeGreaterThan(3000)
    const failures: string[] = []
    for (const question of questions) {
      const fields: [string, string | undefined][] = [
        ['prompt', question.promptMarkdown],
        ['explanation', question.explanationMarkdown],
        ['modelAnswer', question.modelAnswer],
        ...(question.choices ?? []).flatMap((choice): [string, string | undefined][] => [
          [`choice ${choice.key}`, choice.content],
          [`rationale ${choice.key}`, choice.rationaleMarkdown],
        ]),
      ]
      for (const [field, markdown] of fields) {
        if (markdown?.includes('**') && literalStrongOutsideCode(markdown)) failures.push(`${question.contentKey} ${field}`)
      }
    }
    expect(failures).toEqual([])
  }, 120_000)
})
