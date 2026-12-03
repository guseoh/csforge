import { describe, expect, it } from 'vitest'
import { compactMarkdownPreview, removeDuplicateLeadingHeading } from './markdown'

describe('removeDuplicateLeadingHeading', () => {
  it('removes only a matching first heading and keeps following Markdown intact', () => {
    expect(removeDuplicateLeadingHeading('# Title\n\n## Section\n\nBody', 'Title')).toBe('## Section\n\nBody')
  })

  it('accepts safe whitespace and closing ATX markers', () => {
    expect(removeDuplicateLeadingHeading('  #  Title  #\n\nBody', 'Title')).toBe('Body')
  })

  it('keeps a different first heading or a heading that is not leading content', () => {
    expect(removeDuplicateLeadingHeading('# Other\n\nBody', 'Title')).toBe('# Other\n\nBody')
    expect(removeDuplicateLeadingHeading('Intro\n\n# Title\n\nBody', 'Title')).toBe('Intro\n\n# Title\n\nBody')
  })
})

describe('compactMarkdownPreview', () => {
  it('removes visible Markdown syntax while keeping readable list context', () => {
    expect(compactMarkdownPreview('# 제목\n\n`inline` [문서](https://example.com)\n\n| A | B |\n|---|---|\n| 1 | 2 |')).toBe('제목 inline 문서 · A · B · 1 · 2')
  })

  it('replaces fenced code with its first line and truncates long text', () => {
    expect(compactMarkdownPreview('앞\n```java\n\nclass Example {}\nint x;\n```\n뒤')).toBe('앞 코드: class Example {} 뒤')
    expect(compactMarkdownPreview('앞\n```java\nclass Example {}\n```\n뒤', 8)).toBe('앞 코드: c…')
    expect(compactMarkdownPreview('앞\n```\n```\n뒤')).toBe('앞 코드 뒤')
  })

  it('makes table and inline-code search titles readable', () => {
    expect(compactMarkdownPreview('다음 두 [[H]]트랜잭션[[/H]] 단위를 비교하라. | 방식 | 단위 |\n| --- | ---: |\n| 하나 | 1 |', Infinity))
      .toBe('다음 두 [[H]]트랜잭션[[/H]] 단위를 비교하라. · 방식 · 단위 · 하나 · 1')
    expect(compactMarkdownPreview('`processed_message(messageId)`를 저장', Infinity)).toBe('processed_message(messageId)를 저장')
    expect(compactMarkdownPreview('__강조__와 _기울임_', Infinity)).toBe('강조와 기울임')
  })

  it('keeps search highlight markers while removing Markdown emphasis', () => {
    expect(compactMarkdownPreview('> **[[H]]학습[[/H]] 목표**를 확인합니다.')).toBe('[[H]]학습[[/H]] 목표를 확인합니다.')
  })
})
