import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import type { createAppRouter } from '../router'
import { ThemeProvider } from './ThemeProvider'
import { ToastProvider } from './toast/ToastProvider'

export function AppProviders({ queryClient, router, hydratePublic }: {
  queryClient: QueryClient
  router: ReturnType<typeof createAppRouter>
  hydratePublic?: boolean
}) {
  return <QueryClientProvider client={queryClient}>
    <ThemeProvider hydratePublic={hydratePublic}>
      <ToastProvider><RouterProvider router={router} /></ToastProvider>
    </ThemeProvider>
  </QueryClientProvider>
}
