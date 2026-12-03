import { stringifySearchWith } from '@tanstack/react-router'

/**
 * Every route search schema reads plain strings (numbers are coerced), so URL values stay unquoted:
 * `?bookmarked=false&level=1` instead of the router default `?bookmarked=%22false%22&level=%221%22`.
 */
export const stringifyUrlSearch = stringifySearchWith(JSON.stringify)

/**
 * Reads every value as a string so `level=1` stays the enum value `'1'`. Values that were shared while the
 * router quoted them (`%22false%22`) are unwrapped to the same string.
 */
export function parseUrlSearch(searchStr: string): Record<string, string> {
  const search: Record<string, string> = {}
  for (const [key, value] of new URLSearchParams(searchStr)) {
    search[key] = unwrapLegacyQuotes(value)
  }
  return search
}

function unwrapLegacyQuotes(value: string) {
  if (value.length < 2 || !value.startsWith('"') || !value.endsWith('"')) return value
  try {
    const parsed: unknown = JSON.parse(value)
    return typeof parsed === 'string' ? parsed : value
  } catch {
    return value
  }
}
