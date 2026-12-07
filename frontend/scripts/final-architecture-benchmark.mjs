import assert from 'node:assert/strict'

import { chromium } from 'playwright'
import { extname, resolve, sep } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

const [dist, expectedSha, block = '1'] = process.argv.slice(2)
if (!dist || !/^[a-f0-9]{40}$/.test(expectedSha ?? '')) {
  throw new Error('Usage: node scripts/initial-rendering-perf.mjs <dist directory> <full source SHA>')
}
const base = resolve(dist)
const { sourceSha } = JSON.parse(await readFile(resolve(base, 'build-info.json'), 'utf8'))
assert.equal(sourceSha, expectedSha, 'build-info.json must identify the measured source')

const contentTypes = {
  '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.json': 'application/json', '.svg': 'image/svg+xml',
}
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  const file = resolve(base, '.' + (path.includes('.') ? path : '/index.html'))
  if (!file.startsWith(base + sep)) return res.writeHead(404).end()
  try {
    const content = await readFile(file)
    const type = contentTypes[extname(file)]
    if (type) res.setHeader('Content-Type', type)
    res.end(content)
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const url = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch(process.env.CI ? {} : { channel: 'chrome' })
try {
  for (const authDelay of [30, 850]) for (const authenticated of [false, true]) {
    for (let i = 0; i < 5; i++) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
      await page.addInitScript(() => {
        window.metrics = { cls: 0, lcp: null, lcpNode: null, shell: null, contentHeading: null }
        const round = Math.round
        new PerformanceObserver(list => {
          for (const entry of list.getEntries()) {
            window.metrics.lcp = round(entry.startTime)
            window.metrics.lcpNode = entry.element?.tagName + '.' + entry.element?.className
          }
        }).observe({ type: 'largest-contentful-paint', buffered: true })
        let first, last, sum = 0
        new PerformanceObserver(list => {
          for (const e of list.getEntries()) if (!e.hadRecentInput) {
            if (last === undefined || e.startTime - last > 1000 || e.startTime - first > 5000) {
              first = e.startTime
              sum = 0
            }
            last = e.startTime
            sum += e.value
            window.metrics.cls = Math.max(window.metrics.cls, sum)
          }
        }).observe({ type: 'layout-shift', buffered: true })
        const observer = new MutationObserver(() => {
          if (window.metrics.shell === null && document.querySelector('.topbar')) window.metrics.shell = round(performance.now())
          if (window.metrics.contentHeading === null && document.querySelector('main h1, .main-content h1, h1')) window.metrics.contentHeading = round(performance.now())
          if (window.metrics.shell !== null && window.metrics.contentHeading !== null) observer.disconnect()
        })
        observer.observe(document, { subtree: true, childList: true })
      })
      const calls = []
      page.on('request', r => { if (r.url().includes('/api/')) calls.push(r.url().split('/api/')[1]) })
      await page.route('**/api/**', async (route) => {
        const path = new URL(route.request().url()).pathname
        if (path === '/api/auth/session') {
          await delay(authDelay)
          return route.fulfill({ json: { mode: 'CLOUD', authenticated, email: authenticated ? 'owner@example.test' : null } })
        }
        if (path === '/api/dashboard') return route.fulfill({ json: { asOf: '2026-12-06T05:00:00Z', studyDate: '2026-12-06', zoneId: 'Asia/Seoul', today: { solvedCount: 0, correctCount: 0, wrongCount: 0, accuracyPercent: 0, reviewDueCount: 0 }, currentStreak: 0, heatmap: [], areaProgress: [], weakTopics: [], recentQuizzes: [], activeQuiz: null } })
        if (path === '/api/concepts') return route.fulfill({ json: { items: [] } })
        if (path.endsWith('/learning-areas')) return route.fulfill({ json: [{ id: 1, slug: 'java', name: 'Java', description: 'Java 언어와 JVM', topicCount: 1, publishedConceptCount: 1 }] })
        return route.fulfill({ json: [] })
      })
      await page.goto(url)
      await page.locator('h1').waitFor({ timeout: 8000 })
      await delay(1250)
      const result = await page.evaluate(() => {
        const resources = performance.getEntriesByType('resource').filter(e => e.name.includes('/api/'))
        const nav = performance.getEntriesByType('navigation')[0]
        const jsBytes = performance.getEntriesByType('resource').filter(e => new URL(e.name).pathname.endsWith('.js')).reduce((sum, e) => sum + e.encodedBodySize, 0)
        return { ...window.metrics, ttfb: nav.responseStart, htmlBytes: nav.encodedBodySize, jsBytes, fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0), waterfall: resources.map(e => [new URL(e.name).pathname, Math.round(e.startTime), Math.round(e.responseEnd), Math.round(e.duration)]) }
      })
      assert.ok(result.shell && result.contentHeading && result.fcp && result.lcp, 'missing startup metric')
      assert.ok(result.waterfall.some(([path]) => path === (authenticated ? '/api/dashboard' : '/api/public/learning-areas')))
      console.log(JSON.stringify({ commit: sourceSha, block, iteration: i + 1, browser: browser.version(), authDelay, authenticated, calls, ...result }))
      await page.close()
    }
  }
} finally { await browser.close(); server.close() }
