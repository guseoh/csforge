import { randomUUID } from 'node:crypto'

export default function handler(req, res) {
  const request = new URL(req.url, 'https://fixture.invalid')
  const run = request.searchParams.get('run')
  const withdrawal = Number(request.searchParams.get('withdrawAt'))
  res.setHeader('X-Fixture-Origin-Call', randomUUID())
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store')
  if (!run || !Number.isSafeInteger(withdrawal) || withdrawal <= Date.now()) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(404).json({ status: 'withdrawn' })
  }
  const tag = 'W/"phase3-synthetic-v1"'
  res.setHeader('ETag', tag)
  res.setHeader('Vary', 'Accept')
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate')
  res.setHeader('CDN-Cache-Control', 'max-age=20')
  res.setHeader('Vercel-Cache-Tag', 'csforge-phase3-synthetic-withdrawal')
  if (req.headers['if-none-match'] === tag) return res.status(304).end()
  return res.status(200).json({ status: 'published', revision: 1 })
}
