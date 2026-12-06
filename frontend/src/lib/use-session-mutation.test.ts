import { MutationObserver, QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { advanceSessionGeneration } from './session-generation'
import { useSessionMutation } from './use-session-mutation'

vi.mock('@tanstack/react-query', async (importOriginal) => {
  const query = await importOriginal<typeof import('@tanstack/react-query')>()
  return {
    ...query,
    useMutation: (options: ConstructorParameters<typeof MutationObserver>[1]) => {
      const observer = new query.MutationObserver(new query.QueryClient(), options)
      return { mutateAsync: observer.mutate.bind(observer) }
    },
  }
})

describe('session mutation callbacks', () => {
  it.each(['same session', 'logout', 'expiry'] as const)('handles a deferred success after %s', async (transition) => {
    let finish!: (value: number) => void
    const client = new QueryClient()
    const uiEffect = vi.fn()
    const mutation = useSessionMutation({
      mutationFn: () => new Promise<number>((resolve) => { finish = resolve }),
      onSuccess: (value) => {
        client.setQueryData(['quiz'], value)
        uiEffect()
      },
    })
    const pending = mutation.mutateAsync()
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    if (transition !== 'same session') advanceSessionGeneration()
    finish(41)

    await expect(pending).resolves.toBe(41)
    expect(client.getQueryData(['quiz'])).toBe(transition === 'same session' ? 41 : undefined)
    expect(uiEffect).toHaveBeenCalledTimes(transition === 'same session' ? 1 : 0)
    client.clear()
  })
})
