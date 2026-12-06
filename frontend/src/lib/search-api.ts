import { request } from './http'

export type SearchDocumentType = 'CONCEPT' | 'QUESTION' | 'PERSONAL_NOTE' | 'WRONG_NOTE' | 'REFERENCE'
export type SearchSort = 'RELEVANCE' | 'RECENT' | 'TITLE'

export interface SearchResultItem {
  documentType: SearchDocumentType
  sourceId: number
  title: string
  highlightedTitle: string
  snippet: string
  areaSlugs: string[]
  areaNames: string[]
  topicContentKeys: string[]
  topicTitles: string[]
  levels: number[]
  updatedAt: string
  conceptId: number | null
  questionId: number | null
  referenceUrl: string | null
}

export interface SearchPage {
  query: string
  page: number
  size: number
  totalHits: number
  totalPages: number
  tookMillis: number
  items: SearchResultItem[]
}

export interface SearchSuggestion {
  documentType: SearchDocumentType
  sourceId: number
  title: string
  conceptId: number | null
  questionId: number | null
  referenceUrl: string | null
}

export interface SearchFilterArea {
  areaSlug: string
  areaName: string
  topics: { contentKey: string; title: string }[]
}

export interface SearchStatus {
  state: 'READY'
  searchableDocuments: number
}

function appendCsv(params: URLSearchParams, key: string, value: string) {
  value.split(',').map((item) => item.trim()).filter(Boolean).forEach((item) => params.append(key, item))
}

export function searchDocuments(filters: {
  q: string
  types: string
  areas: string
  topics: string
  levels: string
  sort: SearchSort
  page: number
  size?: number
}, publicOnly = false): Promise<SearchPage> {
  const params = new URLSearchParams({
    q: filters.q,
    sort: filters.sort,
    page: String(filters.page),
    size: String(filters.size ?? 20),
  })
  appendCsv(params, 'type', filters.types)
  appendCsv(params, 'area', filters.areas)
  appendCsv(params, 'topic', filters.topics)
  appendCsv(params, 'level', filters.levels)
  return request<SearchPage>(`/api/${publicOnly ? 'public/' : ''}search?${params.toString()}`)
}

export function getSearchSuggestions(q: string, size = 8, publicOnly = false): Promise<SearchSuggestion[]> {
  const params = new URLSearchParams({ q, size: String(size) })
  return request<SearchSuggestion[]>(`/api/${publicOnly ? 'public/' : ''}search/suggestions?${params.toString()}`)
}

export function getSearchFilterOptions(publicOnly = false): Promise<SearchFilterArea[]> {
  return request<SearchFilterArea[]>(`/api/${publicOnly ? 'public/' : ''}search/filter-options`)
}

export function getSearchStatus(publicOnly = false): Promise<SearchStatus> {
  return request<SearchStatus>(`/api/${publicOnly ? 'public/' : ''}search/status`)
}
