// Full-page screenshots and layout metrics for the main CSForge screens.
// Expects the built app on http://127.0.0.1:4173 (`npx vite preview`) with /api answered by scripts/ui-mock-api.mjs.
// Writes <out>/<screen>-<theme>-<width>.png and <out>/metrics.json. Run it for two commits and diff the folders.
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const out = resolve(process.argv[2] ?? '../artifacts/ui-baseline')
const origin = process.env.UI_QA_ORIGIN ?? 'http://127.0.0.1:4173'
mkdirSync(out, { recursive: true })

export const SCREENS = [
  ['home', '/'],
  ['learning-index', '/learning'],
  ['area', '/learning/operating-systems'],
  ['concept', '/concepts/{scheduling}'],
  ['topic-focus', '/learning/operating-systems/topics/{schedulingTopic}/focus'],
  ['compare', '/compare?left={scheduling}&right={fcfs}'],
  ['quiz-setup', '/quiz'],
  ['quiz-session', '/quiz/41'],
  ['quiz-result', '/quiz/34/result'],
  ['wrong-notes', '/wrong-notes'],
  ['review', '/review'],
  ['search', '/search?q=%ED%8A%B8%EB%9E%9C%EC%9E%AD%EC%85%98'],
  ['bookmarks', '/bookmarks'],
]

async function resolveIds() {
  const response = await fetch(`${origin}/api/concepts?area=operating-systems&size=200&page=0&sort=CURRICULUM`)
  const items = (await response.json()).items
  const roundRobin = items.find((item) => item.title.startsWith('라운드 로빈')) ?? items[0]
  const fcfs = items.find((item) => item.title.startsWith('선착순')) ?? items[1]
  return { scheduling: roundRobin.id, fcfs: fcfs.id, schedulingTopic: roundRobin.topicId }
}

const ids = await resolveIds()
const browser = await chromium.launch({ headless: true })
const metrics = []
const errors = []
try {
  for (const theme of ['light', 'dark']) {
    for (const width of [1280, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1, serviceWorkers: 'block', reducedMotion: 'reduce' })
      await context.addInitScript((value) => localStorage.setItem('csforge.theme.v1', value), theme)
      const page = await context.newPage()
      page.on('pageerror', (error) => errors.push({ theme, width, url: page.url(), message: error.message }))
      for (const [name, template] of SCREENS) {
        const path = template.replace(/\{(\w+)\}/g, (_m, key) => String(ids[key]))
        await page.goto(origin + path, { waitUntil: 'networkidle' })
        await page.waitForTimeout(300)
        const measured = await page.evaluate(() => {
          const main = document.querySelector('main') ?? document.body
          const sizes = new Map()
          for (const element of main.querySelectorAll('*')) {
            if (element.children.length || !element.textContent?.trim() || !element.getClientRects().length) continue
            const size = Math.round(parseFloat(getComputedStyle(element).fontSize) * 10) / 10
            sizes.set(size, (sizes.get(size) ?? 0) + 1)
          }
          const visibleButtons = [...main.querySelectorAll('button, a.primary-button, a.secondary-button')].filter((element) => element.getClientRects().length)
          return {
            pageHeight: document.documentElement.scrollHeight,
            horizontalOverflow: document.documentElement.scrollWidth - innerWidth,
            fontSizes: Object.fromEntries([...sizes.entries()].sort((a, b) => a[0] - b[0])),
            textBelow12px: [...sizes.entries()].filter(([size]) => size < 12).reduce((sum, [, count]) => sum + count, 0),
            buttons: visibleButtons.length,
            literalStrongDelimiters: main.innerText.includes('**'),
          }
        })
        metrics.push({ screen: name, path, theme, width, ...measured })
        await page.screenshot({ path: resolve(out, `${name}-${theme}-${width}.png`), fullPage: true, animations: 'disabled' })
      }
      await context.close()
    }
  }
} finally {
  writeFileSync(resolve(out, 'metrics.json'), JSON.stringify({ origin, ids, metrics, errors }, null, 2))
  await browser.close()
}
console.log(`UI_BASELINE ${metrics.length} captures, ${errors.length} page errors -> ${out}`)
if (errors.length) process.exitCode = 1
