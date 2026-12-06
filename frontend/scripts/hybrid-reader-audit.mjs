import assert from 'node:assert/strict'
import { createServer, request } from 'node:http'
import { appendFile, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'

const [origin, sha, identifiers, reports] = process.argv.slice(2)
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/)
assert.match(sha, /^[a-f0-9]{40}$/)
const ids = JSON.parse(identifiers)
const ownerCookie = process.env.CSFORGE_PILOT_OWNER_COOKIE
assert.ok(ownerCookie?.startsWith('SESSION='))
const samplePath = join(reports, 'browser.jsonl')
await writeFile(samplePath, '')
const smoke = process.env.CSFORGE_HYBRID_SMOKE === '1'
for (const dist of ['hybrid-client', 'hybrid-baseline']) {
  const buildInfo = JSON.parse(await readFile(`dist/${dist}/build-info.json`, 'utf8'))
  assert.equal(buildInfo.sourceSha, sha)
}

let authDelay = 30
let originDelay = 0
let forceStatus = 0
let forceAuthStatus = 0
let originCalls = []
const relay = createServer(async (incoming, outgoing) => {
  const path = incoming.url
  if (!path?.startsWith('/') || path.startsWith('//')) return outgoing.writeHead(400).end()
  const publicRead = path.startsWith('/api/public/concepts/')
  if (publicRead) await delay(originDelay)
  if (path === '/api/auth/session') await delay(authDelay)
  if (outgoing.destroyed) return
  if (publicRead && forceStatus) {
    outgoing.writeHead(forceStatus, { 'Cache-Control': 'no-store' }).end()
    return
  }
  if (forceAuthStatus && path === '/api/auth/session') {
    return outgoing.writeHead(forceAuthStatus, { 'Cache-Control': 'no-store' }).end()
  }
  const started = performance.now()
  const upstream = request(origin + path, { method: incoming.method, headers: incoming.headers }, response => {
    let bytes = 0
    response.on('data', chunk => { bytes += chunk.length })
    response.on('end', () => originCalls.push({
      path, status: response.statusCode, bytes, ms: performance.now() - started,
      hasCookie: Boolean(incoming.headers.cookie), hasAuthorization: Boolean(incoming.headers.authorization),
    }))
    outgoing.writeHead(response.statusCode, response.headers)
    response.pipe(outgoing)
  })
  upstream.on('error', () => outgoing.writeHead(502).end())
  incoming.pipe(upstream)
})
await new Promise(resolve => relay.listen(0, '127.0.0.1', resolve))
process.env.CSFORGE_HYBRID_ORIGIN = 'http://127.0.0.1:' + relay.address().port
process.env.VITE_API_PROXY_TARGET = process.env.CSFORGE_HYBRID_ORIGIN
process.env.CSFORGE_HYBRID_CONCEPT_IDS = ids.join(',')
const open = (mode, dist, port = 0) => preview({
  mode, logLevel: 'silent', build: { outDir: 'dist/' + dist },
  preview: { host: '127.0.0.1', port, strictPort: true },
})
const close = vite => new Promise(resolve => { vite.httpServer.closeAllConnections(); vite.httpServer.close(resolve) })
const server = await open('hybrid-pilot', 'hybrid-client')
const url = 'http://127.0.0.1:' + server.httpServer.address().port
const route = (id, mode) => '/concepts/' + id + (mode === 'csr' ? '' : '?pilot=' + mode)
const browser = await chromium.launch(process.env.CI ? {} : { channel: 'chrome' })
const qa = []

function instrument() {
  window.readerMetrics = { cls: 0, lcp: null, public: null, private: null }
  new PerformanceObserver(list => {
    const entry = list.getEntries().at(-1)
    window.readerMetrics.lcp = entry.startTime
  }).observe({ type: 'largest-contentful-paint', buffered: true })
  let first, last, total = 0
  new PerformanceObserver(list => {
    for (const entry of list.getEntries()) if (!entry.hadRecentInput) {
      if (last === undefined || entry.startTime - last > 1000 || entry.startTime - first > 5000) {
        first = entry.startTime
        total = 0
      }
      last = entry.startTime
      total += entry.value
      window.readerMetrics.cls = Math.max(total, window.readerMetrics.cls)
    }
  }).observe({ type: 'layout-shift', buffered: true })
  const observer = new MutationObserver(() => {
    if (window.readerMetrics.public === null && document.querySelector('.public-reader h1')) window.readerMetrics.public = performance.now()
    if (window.readerMetrics.private === null && document.querySelector('.concept-page:not(.public-reader) h1')) window.readerMetrics.private = performance.now()
  })
  observer.observe(document, { childList: true, subtree: true })
}

async function measure(page, target, config, warm = false) {
  originCalls = []
  const errors = []
  const authOrder = []
  const errorListener = error => errors.push(String(error))
  const consoleListener = message => {
    if (/hydration|hydrated|did not match|Content Security Policy/i.test(message.text()) && message.type() === 'error') errors.push(message.text())
  }
  const requestListener = request => {
    const path = new URL(request.url()).pathname
    if (/^\/api\/(?!auth\/|public\/)/.test(path)) authOrder.push('private-request')
  }
  const responseListener = response => {
    if (new URL(response.url()).pathname === '/api/auth/session') authOrder.push('session-response')
  }
  page.on('pageerror', errorListener).on('console', consoleListener).on('request', requestListener).on('response', responseListener)
  try {
    const session = page.waitForResponse(res => new URL(res.url()).pathname === '/api/auth/session')
    const response = warm ? await page.reload() : await page.goto(target)
    assert.equal(response.status(), 200)
    const privateTitle = page.locator('.concept-page:not(.public-reader) h1')
    const title = config.owner ? privateTitle : page.locator('.public-reader h1')
    await title.waitFor({ timeout: 8000 })
    await session
    await page.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length && window.readerMetrics.lcp !== null)
    await delay(150)
    if (config.owner) {
      assert.ok(authOrder.indexOf('private-request') > authOrder.indexOf('session-response') && authOrder.includes('session-response'))
    } else {
      assert.ok(!authOrder.includes('private-request'))
    }
    const browserTiming = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0]
      const resources = performance.getEntriesByType('resource')
      return {
        ...window.readerMetrics,
        ttfb: nav.responseStart, htmlBytes: nav.encodedBodySize,
        fcp: performance.getEntriesByName('first-contentful-paint')[0].startTime,
        hydrationCommit: performance.getEntriesByName('reader-hydrated')[0]?.startTime ?? null,
        jsBytes: resources.filter(entry => /\.js($|\?)/.test(entry.name) && entry.transferSize).reduce((sum, entry) => sum + entry.encodedBodySize, 0),
        serverTiming: nav.serverTiming.map(t => [t.name, t.duration]),
        waterfall: resources.filter(e => e.name.includes('/api/')).map(e => ({
          path: new URL(e.name).pathname, start: e.startTime, end: e.responseEnd, bytes: e.encodedBodySize,
        })),
      }
    })
    assert.deepEqual(errors, [])
    let interactionMs = null
    if (!config.owner) {
      const before = performance.now()
      await page.getByRole('button', { name: '커리큘럼 보기' }).click()
      await page.getByRole('navigation', { name: '관련 개념' }).waitFor()
      interactionMs = performance.now() - before
    }
    await appendFile(samplePath, JSON.stringify({
      sha, chrome: browser.version(), ...config, warm, ...browserTiming, interactionMs, authOrder,
      originCalls, ssrOriginBytes: Number(response.headers()['x-reader-origin-bytes'] ?? 0),
      rendererRss: Number(response.headers()['x-reader-renderer-rss'] ?? 0),
    }) + '\n')
  } finally {
    page.off('pageerror', errorListener).off('console', consoleListener).off('request', requestListener).off('response', responseListener)
  }
}

async function scenario({ id, width, mode, owner, worker, iteration }) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: worker ? 'allow' : 'block' })
  try {
    if (owner) await context.addCookies([{ name: 'SESSION', value: ownerCookie.slice('SESSION='.length), url }])
    const page = await context.newPage()
    await page.addInitScript(instrument)
    const config = { id, width, mode, owner, worker, authDelay, originDelay, iteration }
    await measure(page, url + route(id, mode), config)
    if (worker) await page.evaluate(() => navigator.serviceWorker.ready)
    await measure(page, url + route(id, mode), config, true)
  } finally {
    await context.close()
  }
}

async function verifyWorkerUpgrade(id) {
  const oldServer = await open('production', 'hybrid-baseline')
  const port = oldServer.httpServer.address().port
  const isolated = 'http://127.0.0.1:' + port
  const context = await browser.newContext({ serviceWorkers: 'allow' })
  let upgraded
  let oldClosed = false
  try {
    const page = await context.newPage()
    await page.goto(isolated + route(id, 'csr'))
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.reload()
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
    await close(oldServer)
    oldClosed = true
    upgraded = await open('hybrid-pilot', 'hybrid-client', port)
    const legacy = await page.goto(isolated + route(id, 'ssr'))
    assert.ok(legacy.fromServiceWorker())
    assert.doesNotMatch(await legacy.text(), /id="reader-pilot"/)
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration()
      await registration.update()
      const installing = registration.installing
      if (installing && installing.state === 'installing') {
        await new Promise(resolve => installing.addEventListener('statechange', resolve, { once: true }))
      }
      const waiting = registration.waiting
      // The page or browser can activate the worker while update() is resolving.
      if (waiting) {
        const activate = new Promise(resolve => waiting.addEventListener('statechange', function changed() {
          if (waiting.state === 'activated' || waiting.state === 'redundant') {
            waiting.removeEventListener('statechange', changed)
            resolve()
          }
        }))
        waiting.postMessage({ type: 'SKIP_WAITING' })
        await activate
      }
    })
    const current = await page.reload()
    assert.equal(current.headers()['cache-control'], 'no-store')
    assert.ok(!current.fromServiceWorker())
    assert.match(await current.text(), /id="reader-pilot"/)
    qa.push({ test: 'old installed SW masks SSR; updated pilot SW bypasses Concept HTML' })
  } finally {
    await context.close()
    if (!oldClosed) await close(oldServer)
    if (upgraded) await close(upgraded)
  }
}

async function verifyNavigationAndLogout(id) {
  const guest = await browser.newContext({ serviceWorkers: 'block' })
  try {
    const page = await guest.newPage()
    await page.goto(url + route(id, 'ssr'))
    const diagram = page.getByRole('group', { name: '참조 값 복사 단계 조작' })
    await diagram.getByRole('button', { name: '다음 →' }).click()
    assert.ok(await page.getByText('현재 실행 · 2단계').isVisible())
    await page.getByRole('link', { name: '다른 개념과 비교' }).click()
    await page.waitForURL('**/compare?*')
    await page.goBack()
    await page.locator('.public-reader h1').waitFor()
    qa.push({ test: 'SSR link, client routing and back navigation' })
    const accesses = []
    page.on('request', request => {
      if (/^\/api\/(?!auth\/|public\/)/.test(new URL(request.url()).pathname)) accesses.push('private')
    })
    await guest.addCookies([{ name: 'SESSION', value: 'cGlsb3QtZXhwaXJlZA==', url }])
    const expired = page.waitForResponse(res => new URL(res.url()).pathname === '/api/auth/session')
    await page.goto(url + route(id, 'ssr'))
    assert.equal((await (await expired).json()).authenticated, false)
    assert.deepEqual(accesses, [])
    qa.push({ test: 'unknown session cookie is anonymous at actual Spring origin' })
  } finally {
    await guest.close()
  }
  const owner = await browser.newContext({ serviceWorkers: 'block' })
  try {
    await owner.addCookies([{ name: 'SESSION', value: ownerCookie.slice('SESSION='.length), url }])
    const page = await owner.newPage()
    forceAuthStatus = 503
    await page.goto(url + route(id, 'ssr'))
    await page.locator('.public-reader h1').waitFor()
    await page.getByRole('button', { name: '다시 확인' }).waitFor()
    assert.equal(await page.locator('.concept-page:not(.public-reader)').count(), 0)
    forceAuthStatus = 0
    await page.getByRole('button', { name: '다시 확인' }).click()
    await page.locator('.concept-page:not(.public-reader) h1').waitFor()
    await page.getByRole('button', { name: '설정 및 계정 메뉴' }).click()
    const logout = page.waitForResponse(res => new URL(res.url()).pathname === '/api/auth/logout')
    await page.getByRole('button', { name: '로그아웃' }).click()
    assert.equal((await logout).status(), 204)
    await page.waitForURL(url + '/')
    await page.goto(url + route(id, 'ssr'))
    await page.locator('.public-reader h1').waitFor()
    assert.equal(await page.locator('.concept-page:not(.public-reader)').count(), 0)
    qa.push({ test: 'auth 503 leaves the public Reader visible; retry confirms actual owner; CSRF logout returns to public' })
  } finally {
    forceAuthStatus = 0
    await owner.close()
  }
}

try {
  const id = ids[0]
  const ssr = route(id, 'ssr')
  const noJs = await browser.newContext({ javaScriptEnabled: false })
  try {
    for (const [index, conceptId] of ids.entries()) {
      const page = await noJs.newPage()
      const document = await page.goto(url + route(conceptId, 'ssr'))
      assert.equal(document.status(), 200)
      assert.equal(document.headers()['cache-control'], 'no-store')
      assert.ok(await page.locator('.public-reader article').innerText())
      assert.ok(await page.locator('.public-reader article .learning-visualization').count() > 0)
      if (index === 2) assert.ok(await page.locator('.public-reader article svg').count() > 0, 'server must emit DNS SVG')
      qa.push({ test: 'no JavaScript: public article and diagram', id: conceptId, coldRenderer: index === 0,
        serverTiming: document.headers()['server-timing'], originRss: Number(document.headers()['x-reader-renderer-rss']) })
    }
  } finally {
    await noJs.close()
  }

  originCalls = []
  const ownerSsr = await fetch(url + ssr, { headers: { Cookie: ownerCookie, Authorization: 'Bearer fixture-not-forwarded' } })
  assert.equal(ownerSsr.status, 200)
  assert.doesNotMatch(await ownerSsr.text(), /pilot-unsigned-private-note|owner@example\.com|fixture-not-forwarded/)
  assert.deepEqual(originCalls.map(({ hasCookie, hasAuthorization }) => [hasCookie, hasAuthorization]), [[false, false]])
  qa.push({ test: 'owner HTML isolation and outbound header isolation' })

  forceStatus = 503
  const error = await fetch(url + ssr)
  assert.equal(error.status, 502)
  assert.ok((await error.text()).includes('기존 화면으로 열기'))
  forceStatus = 0
  originDelay = 2300
  assert.equal((await fetch(url + ssr)).status, 504)
  originDelay = 0
  assert.equal((await fetch(url + ssr)).status, 200)
  qa.push({ test: 'origin 503, timeout, CSR fallback link and successful retry', statuses: [502, 504, 200] })

  for (const width of smoke ? [1440] : [1280, 1440]) {
    for (const wait of smoke ? [30] : [30, 850]) {
      authDelay = wait
      for (const owner of [false, true]) for (let iteration = 0; iteration < (smoke ? 1 : 5); iteration++) {
        const modes = ['csr', 'prefetch', 'ssr']
        for (let offset = 0; offset < modes.length; offset++) {
          await scenario({ id, width, owner, mode: modes[(offset + iteration) % modes.length], worker: false, iteration })
        }
      }
    }
  }
  authDelay = 850
  originDelay = 120
  if (!smoke) for (let iteration = 0; iteration < 5; iteration++) {
    for (const mode of ['csr', 'prefetch', 'ssr']) await scenario({ id: ids[1], width: 1440, mode, owner: false, worker: false, iteration })
  }
  authDelay = 30
  originDelay = 0
  if (!smoke) for (let iteration = 0; iteration < 5; iteration++) {
    await scenario({ id, width: 1440, mode: 'ssr', owner: false, worker: true, iteration })
  }
  await verifyWorkerUpgrade(id)
  await verifyNavigationAndLogout(id)

  await writeFile(join(reports, 'browser-qa.jsonl'), qa.map(row => JSON.stringify({ sha, ...row })).join('\n') + '\n')
  console.log('PILOT_READY ' + url)
  await new Promise(resolve => { process.stdin.resume(); process.stdin.on('end', resolve) })
} finally {
  await browser.close()
  await close(server)
  relay.closeAllConnections()
  relay.close()
}
