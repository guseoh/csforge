import { describe, expect, it } from 'vitest'
import { pilotState, publicSnapshot } from './contract'
import { encodePilotState, pilotOrigin } from './preview-contract'

const snapshot = {
  id: 3, contentKey: 'fixture.concept', slug: 'concept', level: 1, title: 'Public title',
  contentMarkdown: '</script><script>globalThis.leaked = true</script>\u2028\u2029',
  summary: null, previous: null, next: null, references: [], relatedConcepts: [],
  area: { id: 1, slug: 'fixture', name: 'Fixture', email: 'private-at-nested.example' },
  topic: { id: 2, slug: 'fixture-topic', title: 'Fixture topic' },
  personalNote: { content: 'private-sentinel' },
}

describe('hybrid reader boundary', () => {
  it('round-trips public JSON without allowing an HTML script breakout or private fields', () => {
    const state = pilotState.parse({ mode: 'ssr', id: 3, snapshot })
    const html = encodePilotState(state)
    expect(html.match(/<script\b/g)).toHaveLength(1)
    expect(html.match(/<\/script>/g)).toHaveLength(1)
    expect(html).not.toMatch(/private-sentinel|private-at-nested|\u2028|\u2029/)
    const embedded = html.slice(html.indexOf('>') + 1, html.lastIndexOf('</script>'))
    expect(JSON.parse(embedded).snapshot.contentMarkdown).toBe(snapshot.contentMarkdown)
  })

  it('rejects malformed representations and any configurable outbound endpoint except explicit loopback', () => {
    expect(publicSnapshot.safeParse({ ...snapshot, area: { id: 1 } }).success).toBe(false)
    expect(pilotOrigin('http://127.0.0.1:8080')).toBe('http://127.0.0.1:8080')
    for (const value of ['https://example.com', 'http://169.254.169.254', 'http://127.0.0.1:8080/path',
      'http://name@127.0.0.1:8080', 'http://127.0.0.1:8080?redirect=1']) {
      expect(() => pilotOrigin(value)).toThrow()
    }
  })
})
