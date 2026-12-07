import { QueryClient } from '@tanstack/react-query'
import { createMemoryHistory } from '@tanstack/react-router'
import { PassThrough } from 'node:stream'
import { renderToPipeableStream } from 'react-dom/server'
import type { ReactNode } from 'react'
import { AppProviders } from '../components/AppProviders'
import { publicConceptOptions } from '../lib/public-api'
import { createAppRouter, preloadPublicReader } from '../router'
import { publicSnapshot } from './contract'
import { encodePilotState, pilotOrigin, type ReaderRenderResult } from './preview-contract'

const maxJsonBytes = 8 * 1024 * 1024

function renderHtml(element: ReactNode) {
  return new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = []
    const output = new PassThrough()
    output.on('data', (chunk: Buffer) => chunks.push(chunk))
    output.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    output.on('error', reject)
    const stream = renderToPipeableStream(element, {
      onAllReady: () => stream.pipe(output),
      onError: reject,
    })
  })
}

async function readJson(response: Response) {
  const reader = response.body!.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let json = ''
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      bytes += chunk.value.byteLength
      if (bytes > maxJsonBytes) throw new Error('Public representation exceeds the pilot size limit')
      json += decoder.decode(chunk.value, { stream: true })
    }
    return { bytes, value: JSON.parse(json + decoder.decode()) as unknown }
  } finally {
    await reader.cancel()
  }
}

export async function renderReader(origin: string, path: string, id: number, timeoutMs = 2_000): Promise<ReaderRenderResult> {
  const started = performance.now()
  const signal = AbortSignal.timeout(timeoutMs)
  let response: Response
  let data
  try {
    response = await fetch(`${pilotOrigin(origin)}/api/public/concepts/${id}`, {
      headers: { Accept: 'application/json' }, redirect: 'manual', credentials: 'omit', cache: 'no-store', signal,
    })
    if (response.status !== 200 || !response.headers.get('content-type')?.split(';')[0]?.trim().match(/^application\/json$/i)) {
      await response.body?.cancel()
      return { status: response.status === 404 ? 404 : 502 } as const
    }
    data = await readJson(response)
  } catch {
    return { status: signal.aborted ? 504 : 502 } as const
  }
  const parsed = publicSnapshot.safeParse(data.value)
  if (!parsed.success || parsed.data.id !== id) return { status: 502 } as const
  const originMs = performance.now() - started
  const queryClient = new QueryClient({ defaultOptions: { queries: { enabled: false, gcTime: Infinity } } })
  const router = createAppRouter({ mode: 'ssr', id }, createMemoryHistory({ initialEntries: [path] }))
  queryClient.setQueryData(publicConceptOptions(id).queryKey, parsed.data)
  try {
    await Promise.all([router.load(), preloadPublicReader()])
    const renderStart = performance.now()
    const cpuStart = process.cpuUsage()
    const html = await renderHtml(<AppProviders queryClient={queryClient} router={router} hydratePublic />)
    const cpu = process.cpuUsage(cpuStart)
    return {
      status: 200 as const, html, state: encodePilotState({ mode: 'ssr', id, snapshot: parsed.data }),
      originMs, renderMs: performance.now() - renderStart, cpuMs: (cpu.user + cpu.system) / 1000,
      rssBytes: process.memoryUsage().rss, originBytes: data.bytes, originTag: response.headers.get('etag'),
    }
  } finally {
    queryClient.clear()
  }
}
