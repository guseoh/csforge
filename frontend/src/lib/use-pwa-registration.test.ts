import { describe, expect, it, vi } from 'vitest'
import { observeWaitingWorker } from './use-pwa-registration'

function worker(state: ServiceWorkerState) {
  const target = Object.assign(new EventTarget(), { state })
  return target
}
function registration() {
  return Object.assign(new EventTarget(), {
    installing: null as ReturnType<typeof worker> | null,
    waiting: null as ReturnType<typeof worker> | null,
  })
}

describe('waiting worker observation', () => {
  it('recognizes an already-waiting worker and clears the prompt when activated', () => {
    const reg = registration()
    const waiting = worker('installed')
    reg.waiting = waiting
    const onWaiting = vi.fn()
    const stop = observeWaitingWorker(reg as unknown as ServiceWorkerRegistration, onWaiting)
    expect(onWaiting).toHaveBeenLastCalledWith(true)
    reg.waiting = null
    waiting.state = 'activating'
    waiting.dispatchEvent(new Event('statechange'))
    expect(onWaiting).toHaveBeenLastCalledWith(false)
    stop()
    expect(onWaiting).toHaveBeenCalledTimes(2)
  })

  it('recognizes a newly installed update and detaches listeners on cleanup', () => {
    const reg = registration()
    const onWaiting = vi.fn()
    const stop = observeWaitingWorker(reg as unknown as ServiceWorkerRegistration, onWaiting)
    expect(onWaiting).toHaveBeenLastCalledWith(false)
    const installing = worker('installing')
    reg.installing = installing
    reg.dispatchEvent(new Event('updatefound'))
    expect(onWaiting).toHaveBeenLastCalledWith(false)
    reg.installing = null
    reg.waiting = installing
    installing.state = 'installed'
    installing.dispatchEvent(new Event('statechange'))
    expect(onWaiting).toHaveBeenLastCalledWith(true)
    const calls = onWaiting.mock.calls.length
    stop()
    installing.dispatchEvent(new Event('statechange'))
    reg.dispatchEvent(new Event('updatefound'))
    expect(onWaiting).toHaveBeenCalledTimes(calls)
  })
})
