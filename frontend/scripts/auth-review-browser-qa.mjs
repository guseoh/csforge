import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const origin = process.env.UI_QA_ORIGIN ?? 'http://127.0.0.1:4173'
const dashboard = '오늘의 학습'
const publicHome = 'CS·백엔드 개념을 읽고 연결하세요'
const expired = { status: 401, json: { code: 'UNAUTHENTICATED' } }
const browser = await chromium.launch({ channel: 'chrome' })

async function scenario(label, run) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
  context.setDefaultTimeout(10_000)
  const state = { owner: true, sessions: new Map() }
  await context.route('**/api/auth/session', (route) => {
    const frame = route.request().frame()
    state.sessions.set(frame.page(), (state.sessions.get(frame.page()) ?? 0) + 1)
    return route.fulfill({ json: { mode: 'CLOUD', authenticated: state.owner, email: state.owner ? 'owner@example.test' : null } })
  })
  await context.route('**/api/auth/logout', (route) => {
    assert.equal(route.request().method(), 'POST')
    state.owner = false
    return route.fulfill({ status: 204 })
  })
  try {
    await run(context, state)
    console.log('PASS', label)
  } finally {
    await context.close()
  }
}

const heading = (page, name) => page.getByRole('heading', { name, exact: true })
const dialog = (page) => page.getByRole('dialog')
async function logout(page) {
  await page.getByRole('button', { name: '설정 및 계정 메뉴' }).click()
  await page.getByRole('button', { name: '로그아웃', exact: true }).click()
}

async function ageSession(page) {
  const now = await page.evaluate(() => Date.now())
  await page.clock.setFixedTime(now + 61_000)
}

function changeVisibility(page) {
  return page.evaluate(() => {
    for (const value of ['hidden', 'visible']) {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value })
      window.dispatchEvent(new Event('visibilitychange'))
    }
  })
}

async function personalNote(page) {
  await page.getByRole('button', { name: /✎ 노트/ }).click()
  return page.getByRole('textbox', { name: '개인 노트' })
}

try {
  await scenario('two tabs, fresh focus reuse, stale focus logout and reconnect login', async (context, state) => {
    const tabA = await context.newPage()
    const tabB = await context.newPage()
    for (const page of [tabA, tabB]) {
      await page.goto(origin)
      await heading(page, dashboard).waitFor()
      assert.equal(state.sessions.get(page), 1)
    }

    await logout(tabB)
    await heading(tabB, publicHome).waitFor()
    await changeVisibility(tabA)
    assert.equal(state.sessions.get(tabA), 1)

    await ageSession(tabA)
    await changeVisibility(tabA)
    await heading(tabA, publicHome).waitFor()
    assert.equal(state.sessions.get(tabA), 2)
    assert.equal(await tabA.locator('.topbar').isVisible(), true)

    state.owner = true // Simulate a successful login in another tab.
    await ageSession(tabA)
    await tabA.evaluate(() => {
      window.dispatchEvent(new Event('offline'))
      window.dispatchEvent(new Event('online'))
    })
    await heading(tabA, dashboard).waitFor()
    assert.equal(state.sessions.get(tabA), 3)
  })

  await scenario('direct note save 401 purges owner session and restores the draft', async (context, state) => {
    const page = await context.newPage()
    let noteWrites = 0
    await page.route('**/api/concepts/1/note', (route) => {
      assert.equal(route.request().method(), 'PUT')
      assert.equal(route.request().postDataJSON().content, 'note survives expiry')
      noteWrites += 1
      if (noteWrites === 1) {
        state.owner = false
        return route.fulfill(expired)
      }
      return route.fulfill({ json: { id: 1, content: 'note survives expiry', updatedAt: '2026-12-06T00:00:00Z' } })
    })
    await page.goto(origin + '/concepts/1')
    const input = await personalNote(page)
    await input.fill('note survives expiry')
    await page.getByRole('button', { name: '로그인하고 학습 기록 저장' }).waitFor()
    assert.equal(await page.evaluate(() => localStorage.getItem('csforge:concept:1:note-draft')), 'note survives expiry')
    assert.equal(noteWrites, 1)

    state.owner = true
    await page.reload()
    const restored = await personalNote(page)
    assert.equal(await restored.inputValue(), 'note survives expiry')
    await page.waitForFunction(() => localStorage.getItem('csforge:concept:1:note-draft') === null)
    assert.equal(noteWrites, 2)
  })

  for (const operation of ['answer', 'position']) {
    await scenario('direct quiz ' + operation + ' save 401 preserves the answer draft', async (context, state) => {
      const page = await context.newPage()
      let rejectedRequest
      let finishAnswer
      const pendingAnswer = new Promise((resolve) => { finishAnswer = resolve })
      await page.route('**/api/quizzes/41', async (route) => {
        const response = await route.fetch()
        const data = await response.json()
        const first = { ...data.questions[0], questionType: 'SHORT_ANSWER', choices: [], answer: null }
        await route.fulfill({ response, json: { ...data, lastPosition: 0, questions: [first, ...data.questions.slice(1)] } })
      })
      await page.route('**/api/quizzes/41/**', async (route) => {
        const path = new URL(route.request().url()).pathname
        if (path.endsWith('/' + operation) && !rejectedRequest) {
          rejectedRequest = route.request().method()
          state.owner = false
          return route.fulfill(expired)
        }
        if (path.endsWith('/answer')) {
          await pendingAnswer
          return route.fulfill({ json: { answerText: 'quiz survives expiry', selectedChoiceKey: null, reviewNeeded: false, answeredAt: '2026-12-06T00:00:00Z' } })
        }
        return route.fallback()
      })
      await page.goto(origin + '/quiz/41')
      await page.getByRole('textbox', { name: '문제 답안' }).fill('quiz survives expiry')
      if (operation === 'position') await page.getByRole('button', { name: /^다음/ }).click()
      try {
        await dialog(page).waitFor()
      } finally {
        finishAnswer()
      }
      assert.equal(rejectedRequest, operation === 'answer' ? 'PUT' : 'PATCH')
      assert.equal(await page.evaluate(() => Object.keys(localStorage).some((key) =>
        key.startsWith('csforge:quiz:41:question:') && JSON.parse(localStorage.getItem(key)).answerText === 'quiz survives expiry',
      )), true)

      state.owner = true
      await page.reload()
      const restored = page.getByRole('textbox', { name: '문제 답안' })
      await restored.waitFor()
      assert.equal(await restored.inputValue(), 'quiz survives expiry')
      await page.waitForFunction(() => !Object.keys(localStorage).some((key) => key.startsWith('csforge:quiz:41:question:')))
    })
  }

  await scenario('logout suppresses a late quiz creation and navigation', async (context, state) => {
    const page = await context.newPage()
    let release
    const deferred = new Promise((resolve) => { release = resolve })
    await page.route('**/api/quizzes', async (route) => {
      assert.equal(route.request().method(), 'POST')
      await deferred
      await route.fulfill({ status: 201, json: { quizId: 41 } })
    })
    await page.goto(origin + '/quiz')
    const began = page.waitForRequest((request) => new URL(request.url()).pathname === '/api/quizzes' && request.method() === 'POST')
    const ended = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/quizzes' && response.status() === 201)
    await page.getByRole('button', { name: /^\d+문제 시작$/ }).click()
    await began
    try {
      await logout(page)
      await heading(page, publicHome).waitFor()
    } finally {
      release()
    }
    await ended
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    assert.equal(new URL(page.url()).pathname, '/')
    assert.equal(await dialog(page).count(), 0)
    assert.equal(state.sessions.get(page), 1)
  })
} finally {
  await browser.close()
}
