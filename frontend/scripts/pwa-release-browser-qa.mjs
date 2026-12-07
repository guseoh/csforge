// Real production-mode bundles and Chromium SW; synthetic API, no production traffic.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { chromium } from 'playwright'

const [oldDir, newDir, outDir] = process.argv.slice(2).map(value => resolve(value))
assert(oldDir && newDir && outDir, 'Usage: node scripts/pwa-release-browser-qa.mjs OLD_DIST NEW_DIST OUT')
const oldSha = JSON.parse(await readFile(resolve(oldDir, 'build-info.json'), 'utf8')).sourceSha
const newSha = JSON.parse(await readFile(resolve(newDir, 'build-info.json'), 'utf8')).sourceSha
assert.match(oldSha, /^[0-9a-f]{40}$/)
assert.match(newSha, /^[0-9a-f]{40}$/)
assert.notEqual(oldSha, newSha)
const entryScript = async dir => {
  const html = await readFile(resolve(dir, 'index.html'), 'utf8')
  const match = html.match(/<script\b[^>]*\bsrc="([^"]+)"/)
  assert(match, 'entry script absent')
  return match[1]
}
const oldEntry = await entryScript(oldDir)
const newEntry = await entryScript(newDir)
assert.notEqual(oldEntry, newEntry)
async function assertLoadedEntry(page, entry) {
  await page.waitForFunction(expected => Array.from(document.scripts).some(script => script.src && new URL(script.src).pathname === expected), entry)
}
await mkdir(outDir, { recursive: true })
let dist = oldDir
let failWrites = false
// Controlled HTTP faults on a single loopback origin; no production requests.
let apiSession = null
const apiFaults = new Map()
const apiRequests = []
const evidence = []
const now = '2026-12-06T00:00:00Z'
const saved = { note: '', answer: null }
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' }
function json(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
  res.end(body === undefined ? '' : JSON.stringify(body))
}
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname
    if (path.startsWith('/api/')) {
      const method = req.method
      const key = method + ' ' + path
      const fault = apiFaults.get(key)?.shift()
      const entry = { method, path, at: performance.now(), fault: fault?.kind ?? null }
      apiRequests.push(entry)
      if (fault?.kind === 'status') return json(res, fault.status, fault.body ?? { message: 'injected HTTP failure' })
      if (fault?.kind === 'hang') {
        // Keep headers/body open until the real browser's fetch deadline aborts.
        res.on('close', () => { entry.closedAt = performance.now() })
        return
      }
      if (fault?.kind === 'disconnect') {
        res.writeHead(200, { 'content-type': 'application/json', 'content-length': '128', 'cache-control': 'no-store' })
        res.flushHeaders()
        res.write('{"partial":')
        setTimeout(() => res.destroy(), 50)
        return
      }
      if (path === '/api/auth/session' && apiSession !== null) return json(res, 200, apiSession)
      if (req.method === 'PUT' && (path === '/api/concepts/1/note' || /^\/api\/quizzes\/41\/questions\/\d+\/answer$/.test(path))) {
        const chunks = []
        for await (const chunk of req) chunks.push(chunk)
        const body = JSON.parse(Buffer.concat(chunks).toString())
        if (failWrites) return json(res, 503, { message: 'fixture write unavailable' })
        if (path.endsWith('/note')) {
          saved.note = body.content
          return json(res, 200, { id: 1, content: saved.note, updatedAt: now })
        }
        saved.answer = { ...body, answeredAt: now }
        return json(res, 200, saved.answer)
      }
      const upstream = await fetch('http://127.0.0.1:8080' + req.url, { method: req.method })
      if (req.method === 'GET' && (path === '/api/quizzes/41' || path === '/api/concepts/1') && upstream.ok) {
        const data = await upstream.json()
        if (path.endsWith('/41')) {
          data.lastPosition = 0
          data.questions[0] = { ...data.questions[0], questionType: 'SHORT_ANSWER', choices: [], answer: saved.answer }
        } else if (saved.note) {
          data.personalNote = { id: 1, content: saved.note, updatedAt: now }
        }
        return json(res, 200, data)
      }
      res.writeHead(upstream.status, { 'content-type': upstream.headers.get('content-type') ?? 'application/json', 'cache-control': 'no-store' })
      return res.end(Buffer.from(await upstream.arrayBuffer()))
    }
    const relative = decodeURIComponent(path).replace(/^\/+/, '')
    const file = resolve(dist, relative || 'index.html')
    if (!file.startsWith(dist + sep)) return json(res, 400, {})
    let content
    let served = file
    try { content = await readFile(file) } catch {
      if (extname(file)) return json(res, 404, {})
      served = resolve(dist, 'index.html')
      content = await readFile(served)
    }
    res.writeHead(200, { 'content-type': types[extname(served)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
    res.end(content)
  } catch (error) {
    if (!res.headersSent) json(res, 502, { message: String(error) })
    else res.destroy()
  }
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const origin = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'allow' })
context.setDefaultTimeout(25_000)
const record = (scenario, details = {}) => {
  const entry = { scenario, oldSha, newSha, ...details }
  evidence.push(entry)
  console.log(JSON.stringify(entry))
}
const ready = async page => {
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
  await page.getByRole('heading', { name: '오늘의 학습', exact: true }).waitFor()
}
async function checkForWaiting(page) {
  await page.evaluate(async () => { const reg = await navigator.serviceWorker.getRegistration(); await reg.update() })
  await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.waiting?.state === 'installed')
}
const update = page => page.getByRole('button', { name: '업데이트 적용', exact: true })
const noteInput = async page => {
  await page.getByRole('button', { name: /✎ 노트/ }).click()
  return page.getByRole('textbox', { name: '개인 노트' })
}
try {
  const first = await context.newPage()
  await first.goto(origin)
  await ready(first)
  assert.equal(await first.evaluate(async () => (await (await fetch('/build-info.json', { cache: 'no-store' })).json()).sourceSha), oldSha)
  await assertLoadedEntry(first, oldEntry)
  record('old-build-controlled', { entry: oldEntry })
  dist = newDir
  await checkForWaiting(first)
  await update(first).waitFor()
  await Promise.all([first.waitForEvent('load'), update(first).click()])
  await first.getByRole('heading', { name: '오늘의 학습', exact: true }).waitFor()
  assert.equal(await first.evaluate(async () => (await (await fetch('/build-info.json', { cache: 'no-store' })).json()).sourceSha), newSha)
  // A second update probe must find no waiting worker after a successful transition.
  await first.waitForFunction(async () => {
    const reg = await navigator.serviceWorker.getRegistration()
    return reg?.active?.state === 'activated' && !reg.waiting
  })
  await assertLoadedEntry(first, newEntry)
  record('old-to-new-worker-activation', { entry: newEntry })

  // Exercise native registration on a new-build tab, then use the previous artifact
  // as the next deployment. The rollback direction still uses two real SHA bundles.
  await first.close()
  const page = await context.newPage()
  await page.goto(origin + '/concepts/1')
  const note = await noteInput(page)
  failWrites = true
  await note.fill('phase5-note-offline')
  await page.waitForFunction(() => localStorage.getItem('csforge:concept:1:note-draft') === 'phase5-note-offline')
  await page.getByRole('button', { name: '다시 저장', exact: true }).waitFor()
  await context.setOffline(true)
  assert.equal(await page.evaluate(() => navigator.onLine), false)
  assert.equal(await note.inputValue(), 'phase5-note-offline')
  await context.setOffline(false)
  // The note drawer is a native modal dialog; close it before clicking the background update prompt.
  await page.getByRole('button', { name: '개인 노트 닫기', exact: true }).click()
  await page.getByRole('dialog', { name: '개인 노트' }).waitFor({ state: 'hidden' })
  assert.equal(await page.evaluate(() => localStorage.getItem('csforge:concept:1:note-draft')), 'phase5-note-offline')
  dist = oldDir
  await checkForWaiting(page)
  await update(page).waitFor()
  const reloaded = page.waitForEvent('load', { timeout: 35_000 })
  await update(page).click()
  try { await reloaded } catch (error) {
    record('update-diagnostic', await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration()
      return { prompt: document.querySelector('.app-update-prompt')?.textContent ?? null, active: reg?.active?.state, waiting: reg?.waiting?.state, installing: reg?.installing?.state, controller: navigator.serviceWorker.controller?.state }
    }))
    throw error
  }
  await assertLoadedEntry(page, oldEntry)
  const restoredNote = await noteInput(page)
  assert.equal(await restoredNote.inputValue(), 'phase5-note-offline')
  record('rollback-entry-and-note-restored', { entry: oldEntry })

  // Recovery automatically schedules a save. Keep the outage active until that
  // save has failed; otherwise autosave may succeed and no retry button exists.
  const retryNote = page.getByRole('button', { name: '다시 저장', exact: true })
  await retryNote.waitFor()
  assert.equal(saved.note, '')
  assert.equal(await page.evaluate(() => localStorage.getItem('csforge:concept:1:note-draft')), 'phase5-note-offline')
  record('restored-note-save-failed-draft-retained')

  failWrites = false
  const noteSaved = page.waitForResponse(response =>
    new URL(response.url()).pathname === '/api/concepts/1/note'
      && response.request().method() === 'PUT' && response.status() === 200,
  )
  await retryNote.click()
  assert.equal((await (await noteSaved).json()).content, 'phase5-note-offline')
  await page.waitForFunction(() => localStorage.getItem('csforge:concept:1:note-draft') === null)
  assert.equal(saved.note, 'phase5-note-offline')
  record('note-draft-survives-native-worker-update-and-reconnect', { saved: true, draftCleared: true })
  await page.close()

  const quiz = await context.newPage()
  await quiz.goto(origin + '/quiz/41')
  const answer = quiz.getByRole('textbox', { name: '문제 답안' })
  failWrites = true
  await answer.fill('phase5-quiz-offline')
  const hasDraft = () => Object.keys(localStorage).some(key => key.startsWith('csforge:quiz:41:question:') && JSON.parse(localStorage.getItem(key)).answerText === 'phase5-quiz-offline')
  await quiz.waitForFunction(hasDraft)
  await context.setOffline(true)
  assert.equal(await answer.inputValue(), 'phase5-quiz-offline')
  await context.setOffline(false)
  failWrites = false
  await quiz.reload()
  await answer.waitFor()
  assert.equal(await answer.inputValue(), 'phase5-quiz-offline')
  await quiz.waitForFunction(() => !Object.keys(localStorage).some(key => key.startsWith('csforge:quiz:41:question:')))
  assert.equal(saved.answer?.answerText, 'phase5-quiz-offline')
  record('quiz-draft-survives-offline-and-reload')
  await quiz.close()

  // Both tabs run the new native-registration bundle. Only the first accepts
  // the rollback; the sibling retains a failed Quiz draft until it opts in.
  dist = newDir
  const multiContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'allow' })
  multiContext.setDefaultTimeout(25_000)
  try {
    const initiator = await multiContext.newPage()
    await initiator.goto(origin)
    await ready(initiator)
    await assertLoadedEntry(initiator, newEntry)
    const sibling = await multiContext.newPage()
    await sibling.goto(origin + '/quiz/41')
    await assertLoadedEntry(sibling, newEntry)
    const siblingAnswer = sibling.getByRole('textbox', { name: '문제 답안' })
    await siblingAnswer.waitFor()
    failWrites = true
    await siblingAnswer.fill('phase5-other-tab-unsaved')
    const retryAnswer = sibling.getByRole('button', { name: '저장 실패 · 다시 저장', exact: true })
    await retryAnswer.waitFor()
    await sibling.evaluate(() => { window.__phase5DocumentMarker = 'other-tab' })
    const siblingHasDraft = () => Object.keys(localStorage).some(key =>
      key.startsWith('csforge:quiz:41:question:') && JSON.parse(localStorage.getItem(key)).answerText === 'phase5-other-tab-unsaved')
    assert.equal(await sibling.evaluate(siblingHasDraft), true)

    dist = oldDir
    await initiator.bringToFront()
    await checkForWaiting(initiator)
    await update(initiator).waitFor()
    await Promise.all([initiator.waitForEvent('load'), update(initiator).click()])
    await assertLoadedEntry(initiator, oldEntry)
    await initiator.getByRole('heading', { name: '오늘의 학습', exact: true }).waitFor()
    await sibling.bringToFront()
    // Explicitly dispatch focus if the headless environment does not deliver it.
    await sibling.evaluate(() => window.dispatchEvent(new Event('focus')))
    const siblingReload = sibling.getByRole('button', { name: /^(앱 새로고침|업데이트 적용)$/ })
    await siblingReload.waitFor()
    assert.equal(await siblingReload.isDisabled(), true)
    await assertLoadedEntry(sibling, newEntry)
    assert.equal(await sibling.evaluate(() => window.__phase5DocumentMarker), 'other-tab')
    assert.equal(await siblingAnswer.inputValue(), 'phase5-other-tab-unsaved')
    assert.equal(await sibling.evaluate(siblingHasDraft), true)
    record('other-tab-activation-no-reload-and-quiz-blocked')

    failWrites = false
    await retryAnswer.click()
    await sibling.waitForFunction(() => !Object.keys(localStorage).some(key => key.startsWith('csforge:quiz:41:question:')))
    assert.equal(saved.answer?.answerText, 'phase5-other-tab-unsaved')
    await Promise.all([sibling.waitForEvent('load'), siblingReload.click()])
    await assertLoadedEntry(sibling, oldEntry)
    await siblingAnswer.waitFor()
    assert.equal(await siblingAnswer.inputValue(), 'phase5-other-tab-unsaved')
    assert.equal(await sibling.evaluate(() => window.__phase5DocumentMarker), undefined)
    record('other-tab-explicit-recovery-after-quiz-save')
  } catch (error) {
    for (const tab of multiContext.pages()) await tab.screenshot({ path: resolve(outDir, 'multi-tab-failure.png') }).catch(() => {})
    throw error
  } finally {
    failWrites = false
    await multiContext.close()
  }

  // Fault injection into the actual new bundle; disable SW interception here
  // so the dynamic module request reaches the controlled network failure.
  dist = newDir
  const chunkContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
  try {
    const tab = await chunkContext.newPage()
    await tab.goto(origin)
    await tab.getByRole('heading', { name: '오늘의 학습', exact: true }).waitFor()
    await assertLoadedEntry(tab, newEntry)
    await tab.evaluate(() => { window.__phase5DocumentMarker = 'original-document' })
    let missingRequests = 0
    await tab.route('**/assets/ReviewPage-*.js', async route => {
      missingRequests++
      await route.fulfill({ status: 404, contentType: 'text/plain', body: 'injected missing route module' })
    })
    await tab.getByRole('navigation', { name: '주요 학습 메뉴' }).getByRole('link', { name: '복습', exact: true }).click()
    const recovery = tab.getByRole('button', { name: '앱 새로고침', exact: true })
    await recovery.waitFor()
    assert(missingRequests > 0, 'expected a real lazy module request')
    assert.equal(await tab.evaluate(() => window.__phase5DocumentMarker), 'original-document')
    assert.equal(await tab.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('tanstack_router_reload:')).length), 0)
    record('lazy-module-404-no-implicit-reload', { missingRequests })
    await tab.unroute('**/assets/ReviewPage-*.js')
    await Promise.all([tab.waitForEvent('load'), recovery.click()])
    await assertLoadedEntry(tab, newEntry)
    await tab.getByRole('heading', { name: '복습', exact: true }).waitFor()
    assert.equal(await tab.locator('.route-state-error').count(), 0)
    assert.equal(await tab.evaluate(() => window.__phase5DocumentMarker), undefined)
    record('lazy-module-explicit-recovery')
  } catch (error) {
    for (const tab of chunkContext.pages()) await tab.screenshot({ path: resolve(outDir, 'chunk-failure.png') }).catch(() => {})
    throw error
  } finally {
    await chunkContext.close()
  }
  // Exercise the actual production bundle and fetch implementation without SW.
  // HTTP status/timeout/socket faults are injected at the local HTTP server.
  const guestSession = { authenticated: false, mode: 'CLOUD', email: null }
  const ownerSession = { authenticated: true, mode: 'CLOUD', email: 'owner@example.test' }
  const apiPath = '/api/public/learning-areas'
  const attempts = (path, method = 'GET') => apiRequests.filter(row => row.path === path && row.method === method)
  const setFaults = (path, faults, method = 'GET') => apiFaults.set(method + ' ' + path, [...faults])
  const faultStatus = status => ({ kind: 'status', status })
  const publicHome = tab => tab.getByRole('heading', { name: 'CS·백엔드 개념을 읽고 연결하세요', exact: true })
  const ownerHome = tab => tab.getByRole('heading', { name: '오늘의 학습', exact: true })
  const sessionNotice = tab => tab.locator('.session-notice')
  const privateCalls = () => apiRequests.filter(row => !row.path.startsWith('/api/auth/') && !row.path.startsWith('/api/public/'))
  async function apiScenario(name, run) {
    apiFaults.clear()
    apiRequests.length = 0
    apiSession = guestSession
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
    ctx.setDefaultTimeout(35_000)
    const tab = await ctx.newPage()
    try {
      await run(tab, ctx)
      record(name, { attempts: apiRequests.map(({ method, path, fault, at, closedAt }) => ({ method, path, fault, at, ...(closedAt === undefined ? {} : { closedAt }) })) })
    } catch (error) {
      await tab.screenshot({ path: resolve(outDir, name + '-failure.png') }).catch(() => {})
      record(name + '-diagnostic', { error: String(error), attempts: apiRequests })
      throw error
    } finally {
      await ctx.close()
      apiSession = null
      apiFaults.clear()
    }
  }
  await apiScenario('public-503-retries-then-recovers', async tab => {
    setFaults(apiPath, [faultStatus(503), faultStatus(503)])
    await tab.goto(origin)
    await publicHome(tab).waitFor()
    assert.equal(attempts(apiPath).length, 3)
    assert.deepEqual(attempts(apiPath).map(row => row.fault), ['status', 'status', null])
    assert.equal(privateCalls().length, 0)
  })
  await apiScenario('public-404-no-automatic-retry', async tab => {
    setFaults(apiPath, [faultStatus(404)])
    await tab.goto(origin)
    const retry = tab.locator('.error-state').getByRole('button', { name: '다시 시도', exact: true })
    await retry.waitFor()
    assert.equal(attempts(apiPath).length, 1)
    await retry.click()
    await publicHome(tab).waitFor()
    assert.equal(attempts(apiPath).length, 2)
  })
  await apiScenario('public-read-real-12s-deadline', async tab => {
    setFaults(apiPath, [{ kind: 'hang' }])
    await tab.goto(origin)
    await publicHome(tab).waitFor()
    const rows = attempts(apiPath)
    assert.equal(rows.length, 2)
    assert(rows[1].at - rows[0].at >= 11_500, 'read retried before the configured deadline')
    assert(rows[0].closedAt !== undefined, 'browser did not close the hanging response')
  })
  await apiScenario('private-read-disconnected-response-recovers', async tab => {
    apiSession = ownerSession
    setFaults('/api/dashboard', [{ kind: 'disconnect' }])
    await tab.goto(origin)
    await ownerHome(tab).waitFor()
    assert.equal(attempts('/api/dashboard').length, 2)
  })
  await apiScenario('auth-timeout-invalid-response-and-retry', async tab => {
    setFaults('/api/auth/session', [{ kind: 'hang' }, { kind: 'status', status: 200, body: { authenticated: 'false', mode: 'CLOUD', email: null } }])
    await tab.goto(origin)
    await sessionNotice(tab).waitFor()
    await publicHome(tab).waitFor()
    assert.equal(attempts('/api/auth/session').length, 1)
    assert.equal(privateCalls().length, 0)
    assert(attempts('/api/auth/session')[0].closedAt - attempts('/api/auth/session')[0].at >= 7500)
    const retry = sessionNotice(tab).getByRole('button', { name: '다시 확인', exact: true })
    const malformedResponse = tab.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/session')
    await retry.click()
    assert.equal((await malformedResponse).status(), 200)
    await sessionNotice(tab).getByRole('button', { name: '다시 확인', exact: true }).waitFor()
    assert.equal(attempts('/api/auth/session').length, 2)
    assert.equal(privateCalls().length, 0)
    apiSession = ownerSession
    await retry.click()
    await ownerHome(tab).waitFor()
    assert.equal(attempts('/api/auth/session').length, 3)
  })
  await apiScenario('owner-session-recheck-503-hides-private-screen', async tab => {
    apiSession = ownerSession
    await tab.goto(origin)
    await ownerHome(tab).waitFor()
    setFaults('/api/auth/session', [faultStatus(503)])
    const now = await tab.evaluate(() => Date.now())
    await tab.clock.setFixedTime(now + 61_000)
    await tab.evaluate(() => {
      for (const value of ['hidden', 'visible']) {
        Object.defineProperty(document, 'visibilityState', { configurable: true, value })
        window.dispatchEvent(new Event('visibilitychange'))
      }
    })
    await sessionNotice(tab).waitFor()
    await publicHome(tab).waitFor()
    assert.equal(await ownerHome(tab).count(), 0)
    assert.equal(attempts('/api/auth/session').length, 2)
    await sessionNotice(tab).getByRole('button', { name: '다시 확인', exact: true }).click()
    await ownerHome(tab).waitFor()
    assert.equal(attempts('/api/auth/session').length, 3)
    assert(attempts('/api/dashboard').length >= 2, 'personal data must be loaded anew')
  })
  await apiScenario('private-401-expiry-and-reauthentication', async tab => {
    apiSession = ownerSession
    setFaults('/api/dashboard', [{ kind: 'status', status: 401, body: { code: 'UNAUTHENTICATED' } }])
    await tab.goto(origin)
    await publicHome(tab).waitFor()
    assert.equal(attempts('/api/dashboard').length, 1)
    assert.equal(await ownerHome(tab).count(), 0)
    const now = await tab.evaluate(() => Date.now())
    await tab.clock.setFixedTime(now + 61_000)
    await tab.evaluate(() => {
      window.dispatchEvent(new Event('offline'))
      window.dispatchEvent(new Event('online'))
    })
    await ownerHome(tab).waitFor()
    assert.equal(attempts('/api/dashboard').length, 2)
  })
  await apiScenario('failed-note-write-is-not-replayed', async tab => {
    apiSession = ownerSession
    await tab.goto(origin + '/concepts/1')
    const input = await noteInput(tab)
    const notePath = '/api/concepts/1/note'
    setFaults(notePath, [faultStatus(503)], 'PUT')
    await input.fill('phase5-api-write-recovery')
    const retry = tab.getByRole('button', { name: '다시 저장', exact: true })
    await retry.waitFor()
    assert.equal(attempts(notePath, 'PUT').length, 1)
    assert.equal(await tab.evaluate(() => localStorage.getItem('csforge:concept:1:note-draft')), 'phase5-api-write-recovery')
    await retry.click()
    await tab.waitForFunction(() => localStorage.getItem('csforge:concept:1:note-draft') === null)
    assert.equal(attempts(notePath, 'PUT').length, 2)
    assert.equal(saved.note, 'phase5-api-write-recovery')
  })
} catch (error) {
  record('failure', { message: String(error) })
  for (const page of context.pages()) await page.screenshot({ path: resolve(outDir, 'failure.png') }).catch(() => {})
  throw error
} finally {
  await writeFile(resolve(outDir, 'results.jsonl'), evidence.map(value => JSON.stringify(value)).join('\n') + '\n')
  await context.close()
  await browser.close()
  server.close()
}
