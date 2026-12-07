/** Preserve the original chunk failure without invoking the router's implicit reload. */
export class RouteModuleLoadError extends Error {
  constructor(cause: unknown) {
    super('Route module unavailable', { cause })
    this.name = 'RouteModuleLoadError'
  }
}

export function isStaleLazyChunkError(error: unknown) {
  if (error instanceof RouteModuleLoadError) return true
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
  return /chunkloaderror|loading chunk .+ failed|failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|unable to preload css/i.test(message)
}

/** Keep the lazy component/preload contract; the error boundary owns recovery. */
export function guardRouteImporter<T>(importer: () => Promise<T>): () => Promise<T> {
  return async () => {
    try {
      return await importer()
    } catch (error) {
      if (isStaleLazyChunkError(error)) throw new RouteModuleLoadError(error)
      throw error
    }
  }
}
