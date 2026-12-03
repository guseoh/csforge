import { describe, expect, it } from 'vitest'
import { parseLearningSearch } from './learning-search'
import { parseUrlSearch, stringifyUrlSearch } from './url-search'

describe('URL search serialization', () => {
  it('writes string values without JSON quotes', () => {
    const query = stringifyUrlSearch({ level: '1', bookmarked: 'false', q: 'TCP 연결', page: 0, timeLimitSeconds: null })
    expect(query).toContain('bookmarked=false')
    expect(query).toContain('level=1')
    expect(query).not.toContain('%22')
  })

  it('round-trips through the learning search schema', () => {
    const search = parseLearningSearch(parseUrlSearch(stringifyUrlSearch({ level: '2', bookmarked: 'true', page: 3, q: '"quoted" term' })))
    expect(search).toMatchObject({ level: '2', bookmarked: 'true', page: 3, q: '"quoted" term' })
  })

  it('still reads links that were shared with quoted values', () => {
    const search = parseLearningSearch(parseUrlSearch('?level=%221%22&bookmarked=%22false%22&page=0'))
    expect(search).toMatchObject({ level: '1', bookmarked: 'false', page: 0 })
  })
})
