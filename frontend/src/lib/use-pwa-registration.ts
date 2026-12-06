import { useEffect, useState } from 'react'

/**
 * Observe a generated Workbox worker without any implicit reload listener.
 * The update prompt alone owns the decision to reload the current page.
 */
export function observeWaitingWorker(
  registration: ServiceWorkerRegistration,
  onWaiting: (waiting: boolean) => void,
) {
  let observed: ServiceWorker | null = null
  function refresh() {
    const worker = registration.installing ?? registration.waiting
    if (observed !== worker) {
      observed?.removeEventListener('statechange', refresh)
      observed = worker
      observed?.addEventListener('statechange', refresh)
    }
    onWaiting(registration.waiting?.state === 'installed')
  }

  registration.addEventListener('updatefound', refresh)
  refresh()
  return () => {
    registration.removeEventListener('updatefound', refresh)
    observed?.removeEventListener('statechange', refresh)
  }
}

export function usePwaRegistration(
  onRegistered: (registration: ServiceWorkerRegistration) => void,
) {
  const [updateReady, setUpdateReady] = useState(false)
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
    let disposed = false
    let stopObserving: (() => void) | undefined
    void navigator.serviceWorker.register('/sw.js').then(registration => {
      if (disposed) return
      onRegistered(registration)
      stopObserving = observeWaitingWorker(registration, setUpdateReady)
    }).catch(() => {
      // Failure to register must not prevent the ordinary online app from loading.
    })
    return () => {
      disposed = true
      stopObserving?.()
    }
  }, [onRegistered])
  return updateReady
}
