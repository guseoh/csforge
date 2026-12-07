import { describe, expect, it } from 'vitest'
import { guardRouteImporter, isStaleLazyChunkError, RouteModuleLoadError } from './route-errors'

describe('isStaleLazyChunkError', () => {
  it('recognizes stale dynamic route chunk failures', () => {
    expect(isStaleLazyChunkError(new TypeError('Failed to fetch dynamically imported module: /assets/AreaPage-old.js'))).toBe(true)
    expect(isStaleLazyChunkError(new Error('Loading chunk 17 failed'))).toBe(true)
    expect(isStaleLazyChunkError(new Error('Request failed with status 500'))).toBe(false)
  })
})

describe('route importer recovery boundary', () => {
  it('preserves successful module exports', async () => {
    const module = { default: () => null }
    await expect(guardRouteImporter(async () => module)()).resolves.toBe(module)
  })

  it('preserves the cause without exposing the chunk signature to the router reload heuristic', async () => {
    const cause = new TypeError('Failed to fetch dynamically imported module: /assets/old.js')
    const error = await guardRouteImporter(async () => { throw cause })().catch(error => error)
    expect(error).toBeInstanceOf(RouteModuleLoadError)
    expect(error.cause).toBe(cause)
    expect(error.message).toBe('Route module unavailable')
    expect(isStaleLazyChunkError(error)).toBe(true)
  })

  it('does not turn unrelated exceptions into release errors', async () => {
    const error = new Error('render initialization failed')
    await expect(guardRouteImporter(async () => { throw error })()).rejects.toBe(error)
  })
})
