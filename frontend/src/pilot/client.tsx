import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { AppProviders } from '../components/AppProviders'
import { createAppQueryClient } from '../lib/app-query-client'
import { authSessionOptions } from '../lib/auth-session'
import { publicConceptOptions } from '../lib/public-api'
import { createAppRouter, preloadPublicReader } from '../router'
import { pilotState } from './contract'

export async function startPilot(root: HTMLElement) {
  const queryClient = createAppQueryClient()
  const state = pilotState.parse(JSON.parse(document.getElementById('reader-pilot')!.textContent!))
  const router = createAppRouter(state)
  const hydrate = state.mode === 'ssr'
  if (hydrate) {
    queryClient.setQueryData(publicConceptOptions(state.id).queryKey, state.snapshot)
  } else {
    void queryClient.prefetchQuery({ ...publicConceptOptions(state.id, true), retry: false })
  }
  void queryClient.prefetchQuery(authSessionOptions)
  const app = <StrictMode><AppProviders queryClient={queryClient} router={router} hydratePublic={hydrate} /></StrictMode>
  if (hydrate) {
    // Router 1.132 uses the same Suspense shape on both sides when hydrating a server match.
    router.ssr = { manifest: undefined }
    await Promise.all([router.load(), preloadPublicReader()])
    hydrateRoot(root, app, { onRecoverableError: error => console.error('Reader hydration recovered', error) })
  } else {
    createRoot(root).render(app)
  }
}
