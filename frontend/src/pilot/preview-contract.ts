export type ReaderRenderResult = { status: 404 | 502 | 504 } | {
  status: 200
  html: string
  state: string
  originMs: number
  renderMs: number
  cpuMs: number
  rssBytes: number
  originBytes: number
  originTag: string | null
}

export interface PilotRenderer {
  renderReader(origin: string, path: string, id: number): Promise<ReaderRenderResult>
}

export function pilotOrigin(raw: string) {
  const url = new URL(raw)
  if (url.origin !== raw || url.hostname !== '127.0.0.1' || url.protocol !== 'http:' || !url.port) {
    throw new Error('The pilot origin must be an explicit IPv4 loopback HTTP origin')
  }
  return url.origin
}

export function encodePilotState(state: unknown) {
  const json = JSON.stringify(state).replaceAll('<', '\\u003c').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029')
  return `<script id="reader-pilot" type="application/json">${json}</script>`
}
