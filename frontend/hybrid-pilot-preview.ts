import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Plugin } from 'vite'
import { encodePilotState, pilotOrigin, type PilotRenderer } from './src/pilot/preview-contract'

export function hybridPilotPreview(origin: string | undefined): Plugin {
  return {
    name: 'csforge-hybrid-pilot-preview',
    async configurePreviewServer(server) {
      if (!origin) throw new Error('Set CSFORGE_HYBRID_ORIGIN to the isolated loopback origin')
      const entry = pathToFileURL(resolve(server.config.root, 'dist/hybrid-server/server.js')).href
      const renderer = await import(/* @vite-ignore */ entry) as PilotRenderer
      pilotOrigin(origin)
      const clientDist = resolve(server.config.root, server.config.build.outDir)
      const template = await readFile(resolve(clientDist, 'index.html'), 'utf8')
      const manifest = JSON.parse(await readFile(resolve(clientDist, '.vite/manifest.json'), 'utf8')) as
        Record<string, { css?: string[] }>
      const diagramStyles = manifest['src/components/visualization/LearningVisualization.tsx']?.css ?? []
      const ssrTemplate = template.replace('</head>', () => diagramStyles.map(file =>
        `<link rel="stylesheet" href="/${file}">`).join('') + '</head>')
      const theme = template.match(/<script>([\s\S]*?)<\/script>/)?.[1]
      if (!theme || !template.includes('<div id="root"></div>')) throw new Error('Pilot HTML template has changed')
      const themeHash = createHash('sha256').update(theme.replace(/\r\n?/g, '\n')).digest('base64')
      const emptyScriptHash = createHash('sha256').digest('base64')
      const allowed = new Set((process.env.CSFORGE_HYBRID_CONCEPT_IDS ?? '').split(',').map(Number).filter(id => Number.isSafeInteger(id) && id > 0))
      if (!allowed.size) throw new Error('Set CSFORGE_HYBRID_CONCEPT_IDS to the fixture Concept IDs')

      server.middlewares.use(async (request, response, next) => {
        if (!URL.canParse(request.url ?? '/', 'http://127.0.0.1')) return next()
        const path = new URL(request.url ?? '/', 'http://127.0.0.1')
        const id = Number(/^\/concepts\/([1-9][0-9]*)$/.exec(path.pathname)?.[1])
        const mode = path.searchParams.get('pilot')
        if (request.method !== 'GET' || !allowed.has(id) || (mode !== 'ssr' && mode !== 'prefetch')) return next()

        response.setHeader('Cache-Control', 'no-store')
        response.setHeader('Content-Type', 'text/html; charset=utf-8')
        response.setHeader('X-Content-Type-Options', 'nosniff')
        response.setHeader('Referrer-Policy', 'no-referrer')
        response.setHeader('Content-Security-Policy', `default-src 'self'; script-src 'self' 'sha256-${themeHash}' 'sha256-${emptyScriptHash}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`)
        if (mode === 'prefetch') {
          return response.end(template.replace('</body>', () => encodePilotState({ mode, id }) + '</body>'))
        }
        const result = await renderer.renderReader(origin, path.pathname + path.search, id).catch(() => ({ status: 502 as const }))
        if (result.status !== 200) {
          response.statusCode = result.status
          if (result.status === 404) {
            return response.end('<!doctype html><html lang="ko"><meta charset="utf-8"><title>개념을 찾을 수 없습니다</title><h1>공개 개념을 찾을 수 없습니다.</h1><a href="/learning">학습 영역</a></html>')
          }
          return response.end(`<!doctype html><html lang="ko"><meta charset="utf-8"><title>공개 읽기 오류</title><h1>지금 공개 개념을 불러올 수 없습니다.</h1><a href="${path.pathname}">기존 화면으로 열기</a></html>`)
        }
        response.setHeader('Server-Timing', `public-origin;dur=${result.originMs}, render;dur=${result.renderMs}, render-cpu;dur=${result.cpuMs}`)
        response.setHeader('X-Reader-Origin-Bytes', result.originBytes)
        response.setHeader('X-Reader-Renderer-Rss', result.rssBytes)
        if (result.originTag) response.setHeader('X-Reader-Origin-Tag', result.originTag)
        response.end(ssrTemplate
          .replace('<div id="root"></div>', () => `<div id="root">${result.html}</div>`)
          .replace('</body>', () => result.state + '</body>'))
      })
    },
  }
}
