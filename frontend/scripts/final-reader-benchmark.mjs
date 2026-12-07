import assert from 'node:assert/strict'
import { createServer, request } from 'node:http'
import { appendFile, readFile, writeFile } from 'node:fs/promises'
import { resolve, join, extname, sep } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'

const [origin, id, reports, baseDist, finalDist] = process.argv.slice(2)
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/)
assert.match(id, /^\d+$/)
const ownerCookie = process.env.CSFORGE_READER_OWNER_COOKIE
assert(ownerCookie?.startsWith('SESSION='))
const baseSha = 'c6d108cff8224c531d5d82e148ef35d9055075e0'
const finalSha = '2998f6ab742f29ca0f263ae07abbdd07d698b49f'
for (const [dir, sha] of [[baseDist, baseSha], [finalDist, finalSha]]) {
  assert.equal(JSON.parse(await readFile(join(dir, 'build-info.json'), 'utf8')).sourceSha, sha)
}
const output = join(reports, 'reader.jsonl')
await writeFile(output, '')
let dist = resolve(baseDist)
let authDelay = 30
let originCalls = []
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' }
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  if (path.startsWith('/api/')) {
    if (path === '/api/auth/session') await delay(authDelay)
    if (res.destroyed) return
    const start = performance.now()
    const upstream = request(origin + req.url, { method: req.method, headers: req.headers }, response => {
      let bytes = 0
      response.on('data', chunk => { bytes += chunk.length })
      response.on('end', () => originCalls.push({ path, method: req.method, status: response.statusCode, bytes, ms: performance.now() - start }))
      res.writeHead(response.statusCode, response.headers)
      response.pipe(res)
    })
    upstream.on('error', () => { if (!res.headersSent) res.writeHead(502).end(); else res.destroy() })
    req.pipe(upstream)
    return
  }
  const file = resolve(dist, '.' + (extname(path) ? path : '/index.html'))
  if (!file.startsWith(dist + sep)) return res.writeHead(404).end()
  try {
    const body = await readFile(file)
    res.writeHead(200, {
      'content-type': types[extname(file)] ?? 'application/octet-stream',
      'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-store',
    })
    res.end(body)
  } catch { res.writeHead(404).end() }
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const url = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch(process.env.CI ? {} : { channel: 'chrome' })
function instrument() {
  window.metrics = { lcp: null, cls: 0, heading: null }
  new PerformanceObserver(list => { window.metrics.lcp = list.getEntries().at(-1).startTime }).observe({ type: 'largest-contentful-paint', buffered: true })
  let first, last, total = 0
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) if (!e.hadRecentInput) {
      if (last === undefined || e.startTime - last > 1000 || e.startTime - first > 5000) { first = e.startTime; total = 0 }
      last = e.startTime
      total += e.value
      window.metrics.cls = Math.max(window.metrics.cls, total)
    }
  }).observe({ type: 'layout-shift', buffered: true })
  const observer = new MutationObserver(() => {
    if (window.metrics.heading === null && document.querySelector('.concept-page h1')) {
      window.metrics.heading = performance.now()
      observer.disconnect()
    }
  })
  observer.observe(document, { childList: true, subtree: true })
}
try {
  // Alternate build order to reduce systematic order bias. Each context is cold,
  // followed by a reload with its browser HTTP cache intact (SW disabled).
  for (let iteration = 1; iteration <= 5; iteration++) {
    const order = iteration % 2 ? [[baseDist, baseSha], [finalDist, finalSha]] : [[finalDist, finalSha], [baseDist, baseSha]]
    for (const [directory, sha] of order) for (const wait of [30, 850]) for (const owner of [false, true]) {
      dist = resolve(directory)
      authDelay = wait
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
      try {
        if (owner) await ctx.addCookies([{ name: 'SESSION', value: ownerCookie.slice('SESSION='.length), url }])
        const page = await ctx.newPage()
        await page.addInitScript(instrument)
        for (const warm of [false, true]) {
          originCalls = []
          const errors = []
          const authOrder = []
          const onError = error => errors.push(String(error))
          const onRequest = req => { if (/^\/api\/(?!public\/|auth\/)/.test(new URL(req.url()).pathname)) authOrder.push('private-request') }
          const onResponse = res => { if (new URL(res.url()).pathname === '/api/auth/session') authOrder.push('session-response') }
          page.on('pageerror', onError).on('request', onRequest).on('response', onResponse)
          try {
            const response = warm ? await page.reload() : await page.goto(url + '/concepts/' + id)
            assert.equal(response.status(), 200)
            const heading = page.locator(owner ? '.concept-page:not(.public-reader) h1' : '.public-reader h1')
            await heading.waitFor({ timeout: 15_000 })
            await page.waitForFunction(() => window.metrics.lcp !== null && window.metrics.heading !== null && performance.getEntriesByName('first-contentful-paint').length)
            await delay(500)
            assert.deepEqual(errors, [])
            assert(authOrder.includes('session-response'))
            if (owner) assert(authOrder.indexOf('private-request') > authOrder.indexOf('session-response'))
            else assert(!authOrder.includes('private-request'))
            const metrics = await page.evaluate(() => {
              const nav = performance.getEntriesByType('navigation')[0]
              const resources = performance.getEntriesByType('resource')
              return { ...window.metrics, fcp: performance.getEntriesByName('first-contentful-paint')[0].startTime,
                ttfb: nav.responseStart, htmlBytes: nav.encodedBodySize,
                jsNetworkBytes: resources.filter(e => new URL(e.name).pathname.endsWith('.js') && e.transferSize > 0).reduce((sum, e) => sum + e.encodedBodySize, 0) }
            })
            const row = { sha, originSha: finalSha, id: Number(id), chrome: browser.version(), iteration, authDelay: wait, owner, warm, ...metrics, authOrder, originCalls: [...originCalls] }
            await appendFile(output, JSON.stringify(row) + '\n')
            console.log(JSON.stringify(row))
          } finally { page.off('pageerror', onError).off('request', onRequest).off('response', onResponse) }
        }
      } finally { await ctx.close() }
    }
  }
} finally { await browser.close(); server.closeAllConnections(); server.close() }
