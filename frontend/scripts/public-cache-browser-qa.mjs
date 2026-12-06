import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const [origin] = process.argv.slice(2)
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/, 'Use a loopback backend test server')
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ serviceWorkers: 'block' })
  await page.goto(origin + '/actuator/health')
  const cdp = await page.context().newCDPSession(page)
  const statuses = new Map()
  const reads = new Set()
  await cdp.send('Network.enable')
  cdp.on('Network.requestWillBeSent', (event) => {
    if (event.request.url === origin + '/api/public/learning-areas') reads.add(event.requestId)
  })
  cdp.on('Network.responseReceivedExtraInfo', (event) => statuses.set(event.requestId, event.statusCode))
  const outcomes = await page.evaluate(async () => {
    const read = async () => {
      const response = await fetch('/api/public/learning-areas', { headers: { Accept: 'application/json' } })
      return { status: response.status, json: await response.json() }
    }
    return [await read(), await read()]
  })
  assert.ok(outcomes[0].json.length > 0)
  assert.equal(outcomes[0].status, 200)
  assert.deepEqual(outcomes[0], outcomes[1])
  const transport = [...reads].map((id) => statuses.get(id))
  assert.deepEqual(transport, [200, 304])
  console.log('Chromium transport HTTP 200, 304; Fetch exposed JSON HTTP 200, 200')
} finally {
  await browser.close()
}
