import assert from 'node:assert/strict'

// A deterministic consistency model, independent of the Vercel cache implementation.
const rows = []
let origin = { revision: 1, status: 200 }
let edge = { west: { ...origin }, east: { ...origin } }
const log = (scenario, actual) => rows.push({ scenario, ...actual })
const deliver = ({ region, response }, minimumRevision = 0) => {
  if (response.revision >= minimumRevision && response.status === 200) edge[region] = response
}
const purge = (region, timeout) => {
  if (timeout) return false
  delete edge[region]
  return true
}

const inFlight = { region: 'west', response: { ...origin } }
origin = { revision: 2, status: 200 }
assert.equal(edge.west.revision, 1)
log('positive TTL hides committed update', { edgeRevision: edge.west.revision, originRevision: origin.revision })

const staleWhileRevalidating = edge.west
assert.equal(staleWhileRevalidating.revision, 1)
const failedRefresh = { region: 'west', response: { revision: 2, status: 503 } }
deliver(failedRefresh)
assert.equal(edge.west.revision, 1)
log('soft invalidate refresh fails', { staleRevision: edge.west.revision, originStatus: 503 })
deliver({ region: 'west', response: { ...origin } })
assert.equal(edge.west.revision, 2)
log('soft invalidate serves stale first', { first: staleWhileRevalidating.revision, refreshed: edge.west.revision })

assert.equal(purge('west', true), false)
assert.equal(edge.west.revision, 2)
assert.equal(edge.east.revision, 1)
log('purge timeout and unpropagated peer', { west: edge.west.revision, east: edge.east.revision })

assert.equal(purge('west', false), true)
assert.equal(edge.west, undefined)
assert.equal(edge.east.revision, 1)
log('retry succeeds in one region only', { west: null, east: edge.east.revision })

deliver(inFlight)
assert.equal(edge.west.revision, 1)
log('prior in-flight response recaches after hard purge', { west: edge.west.revision, origin: origin.revision })

for (const region of Object.keys(edge)) {
  purge(region, false)
  purge(region, false)
  deliver({ region, response: { ...origin } }, origin.revision)
}
deliver(inFlight, origin.revision)
assert.equal(edge.west.revision, 2)
assert.equal(edge.east.revision, 2)
log('duplicate purge and out-of-order delivery with revision floor', { west: edge.west.revision, east: edge.east.revision })

assert.equal(purge('west', false), true)
// The mutation happened even if the caller timed out before receiving its acknowledgement.
assert.equal(purge('west', false), true)
deliver({ region: 'west', response: { ...origin } }, origin.revision)
assert.equal(edge.west.revision, 2)
log('lost acknowledgement followed by duplicate retry', { west: edge.west.revision })

origin = { revision: 3, status: 404 }
assert.equal(edge.west.status, 200)
assert.equal(origin.status, 404)
log('fresh positive TTL can outlive withdrawal', { edgeStatus: edge.west.status, originStatus: origin.status })

purge('west', false)
purge('east', false)
deliver({ region: 'west', response: { ...origin } }, origin.revision)
deliver(inFlight, origin.revision)
assert.deepEqual(edge, {})
log('foreground read after withdrawal with revision floor', { status: origin.status, retainedEntries: 0 })

for (const row of rows) console.log(JSON.stringify(row))
