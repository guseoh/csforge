import { randomUUID } from 'node:crypto'
import { setTimeout } from 'node:timers/promises'

const [originHost, rewriteHost, mode, priorRun, priorWithdrawal] = process.argv.slice(2)
if (![originHost, rewriteHost].every(host => /^csforge-[a-z\d-]+\.vercel\.app$/.test(host ?? ''))) {
  throw new Error('Supply the two immutable synthetic Preview hostnames')
}
const run = mode === 'after-invalidation' ? priorRun : randomUUID()
const withdrawAt = mode === 'after-invalidation' ? Number(priorWithdrawal) : Date.now() + 8_000
if (!run || !Number.isSafeInteger(withdrawAt)) throw new Error('Provide the run UUID and withdrawAt from the prime rows')
const search = new URLSearchParams({ run, withdrawAt })
const edgeUrl = 'https://' + rewriteHost + '/api/public/phase3-withdrawal?' + search
const originUrl = 'https://' + originHost + '/api/withdrawal-fixture?' + search
const start = Date.now()

async function sample(label, url, headers = {}) {
  const began = Date.now()
  const response = await fetch(url, { headers: { Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(12_000) })
  const bytes = new Uint8Array(await response.arrayBuffer())
  console.log(JSON.stringify({
    run, withdrawAt, requestedAt: began, label, url, status: response.status,
    sinceStartMs: began - start, elapsedMs: Date.now() - began,
    bytes: bytes.length, vercelCache: response.headers.get('x-vercel-cache'),
    vercelId: response.headers.get('x-vercel-id'), originCall: response.headers.get('x-fixture-origin-call'),
    cacheControl: response.headers.get('cache-control'), etag: response.headers.get('etag'),
  }))
  return response.headers.get('etag')
}

if (mode === 'after-invalidation') {
  await sample('first edge read after preview invalidation', edgeUrl)
  await setTimeout(350)
  await sample('repeat after preview invalidation', edgeUrl)
} else {
  const tag = await sample('edge cold prior to withdrawal', edgeUrl)
  await sample('edge warm prior to withdrawal', edgeUrl)
  await setTimeout(Math.max(0, withdrawAt + 300 - Date.now()))
  await sample('direct origin after withdrawal', originUrl, tag ? { 'If-None-Match': tag } : {})
  await sample('edge after withdrawal within positive TTL', edgeUrl)
  if (mode !== 'before-invalidation') {
    if (tag) await sample('edge conditional after withdrawal within positive TTL', edgeUrl, { 'If-None-Match': tag })
    await setTimeout(Math.max(0, start + 23_000 - Date.now()))
    await sample('edge after TTL expires', edgeUrl, tag ? { 'If-None-Match': tag } : {})
  }
}
