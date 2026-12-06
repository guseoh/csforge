import { randomUUID } from 'node:crypto'

export default function handler(req, res) {
  const url = new URL(req.url, 'https://fixture.invalid')
  const publicResponse = url.searchParams.get('kind') === 'public'
  const variant = url.searchParams.get('variant') ?? 'default'
  res.setHeader('X-Fixture-Origin-Call', randomUUID())
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store')
  if (!publicResponse) {
    res.setHeader('Cache-Control', 'private, no-store')
    const owner = /(?:^|;\s*)fixture-owner=yes(?:;|$)/.test(req.headers.cookie ?? '')
    return res.status(owner ? 200 : 401).json({ viewer: owner ? 'synthetic-owner' : 'anonymous' })
  }

  const tag = 'W/"phase2-fixture-' + (variant === 'other' ? 'other' : 'default') + '"'
  res.setHeader('ETag', tag)
  res.setHeader('Vary', 'Accept')
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate')
  res.setHeader('CDN-Cache-Control', 'max-age=60')
  if (req.headers['if-none-match'] === tag) return res.status(304).end()
  return res.status(200).json({ fixture: 'csforge-phase2', variant: variant === 'other' ? 'other' : 'default' })
}
