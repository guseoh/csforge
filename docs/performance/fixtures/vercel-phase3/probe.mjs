import { randomUUID } from 'node:crypto'
import { setTimeout } from 'node:timers/promises'

const [originHost, rewriteHost] = process.argv.slice(2)
if (![originHost, rewriteHost].every(host => /^csforge-[a-z\d-]+\.vercel\.app$/.test(host ?? ''))) {
  throw new Error('Supply the two immutable synthetic Preview hostnames')
}
const run = randomUUID()
const withdrawAt = Date.now() + 8_000
const search = new URLSearchParams({ run, withdrawAt })
const edgeUrl = 'https://' + rewriteHost + '/api/public/phase3-withdrawal?' + search
const originUrl = 'https://' + originHost + '/api/withdrawal-fixture?' + search
const start = Date.now()

async function sample(label, url, headers = {}) {
  const began = Date.now()
  const response = await fetch(url, { headers: { Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(12_000) })
  const bytes = new Uint8Array(await response.arrayBuffer())
  console.log(JSON.stringify({
    run, label, url, status: response.status, sinceStartMs: began - start, elapsedMs: Date.now() - began,
    bytes: bytes.length, vercelCache: response.headers.get('x-vercel-cache'),
    vercelId: response.headers.get('x-vercel-id'), originCall: response.headers.get('x-fixture-origin-call'),
    cacheControl: response.headers.get('cache-control'), etag: response.headers.get('etag'),
  }))
  return response.headers.get('etag')
}
const tag = await sample('edge cold prior to withdrawal', edgeUrl)
await sample('edge warm prior to withdrawal', edgeUrl)
await setTimeout(Math.max(0, withdrawAt + 300 - Date.now()))
await sample('direct origin after withdrawal', originUrl, tag ? { 'If-None-Match': tag } : {})
await sample('edge after withdrawal within positive TTL', edgeUrl)
if (tag) await sample('edge conditional after withdrawal within positive TTL', edgeUrl, { 'If-None-Match': tag })
await setTimeout(Math.max(0, start + 23_000 - Date.now()))
await sample('edge after TTL expires', edgeUrl, tag ? { 'If-None-Match': tag } : {})
