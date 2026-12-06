import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'

const [origin, preview] = process.argv.slice(2)
if (![origin, preview].every((value) => /^https:\/\/[^/]+\.vercel\.app$/.test(value ?? ''))) {
  throw new Error('Usage: node probe.mjs <fixture origin preview URL> <fixture rewrite preview URL>')
}

const run = randomUUID()
const path = '/api/public/learning-areas?run=' + run
const originPath = '/api/cache-fixture?kind=public&run=' + run
const privatePath = '/api/auth/session?run=' + run

async function sample(label, host, path, headers) {
  const start = performance.now()
  const response = await fetch(host + path, { headers })
  const bytes = await response.arrayBuffer()
  if (!response.headers.has('x-fixture-origin-call') && response.status !== 304) throw new Error('Unexpected response without fixture marker')
  const row = {
    run, label, deployment: new URL(host).hostname, path, status: response.status,
    vercelCache: response.headers.get('x-vercel-cache'), vercelId: response.headers.get('x-vercel-id'),
    originCall: response.headers.get('x-fixture-origin-call'), etag: response.headers.get('etag'),
    cacheControl: response.headers.get('cache-control'), cdnCacheControl: response.headers.get('cdn-cache-control'),
    vary: response.headers.get('vary'), cookieNames: response.headers.getSetCookie().map((cookie) => cookie.split('=', 1)[0]),
    bytes: bytes.byteLength, elapsedMs: Math.round(performance.now() - start),
    data: bytes.byteLength ? JSON.parse(new TextDecoder().decode(bytes)) : null,
  }
  console.log(JSON.stringify(row))
  return row
}

await sample('origin direct 1', origin, originPath)
await sample('origin direct 2', origin, originPath)
const cold = await sample('public cold', preview, path)
await sample('public warm', preview, path)
await sample('public alternate Accept', preview, path, { Accept: 'application/json' })
await sample('public warm with cookie', preview, path, { Cookie: 'fixture-owner=yes' })
await sample('public conditional', preview, path, { 'If-None-Match': cold.etag })
await sample('public with authorization', preview, path, { Authorization: 'Bearer synthetic-fixture' })
await sample('cold authorization key', preview, path + '&auth-probe=1', { Authorization: 'Bearer synthetic-fixture' })
await sample('cold authorization key without header', preview, path + '&auth-probe=1')
await sample('public different query', preview, path + '&variant=other')
await sample('public original key', preview, path)
await sample('private owner', preview, privatePath, { Cookie: 'fixture-owner=yes' })
await sample('private guest', preview, privatePath)
await sample('private owner repeated', preview, privatePath, { Cookie: 'fixture-owner=yes' })
const conditionalPath = path + '&conditional-probe=1'
await sample('prime a separate conditional key', preview, conditionalPath)
await delay(62_000)
await sample('conditional after TTL', preview, conditionalPath, { 'If-None-Match': cold.etag })
await sample('public after TTL', preview, path)
await sample('public after TTL warm', preview, path)
await sample('public forced validation', preview, path, {
  Pragma: 'no-cache',
  'If-None-Match': cold.etag,
})
