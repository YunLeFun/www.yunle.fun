// @vitest-environment nuxt
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { useCopyFeedback } from '../../app/composables/useCopyFeedback'

describe('useCopyFeedback', () => {
  const originalClipboard = navigator.clipboard
  const originalExecCommand = document.execCommand

  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    Object.defineProperty(navigator, 'clipboard', {
      value: originalClipboard,
      configurable: true,
    })
    Object.defineProperty(document, 'execCommand', {
      value: originalExecCommand,
      configurable: true,
    })
  })

  function mountHost() {
    let api!: ReturnType<typeof useCopyFeedback<'k1' | 'k2'>>
    const Host = defineComponent({
      setup() {
        api = useCopyFeedback<'k1' | 'k2'>(1500)
        return () => null
      },
    })
    return {
      mountPromise: mountSuspended(Host),
      getApi: () => api,
    }
  }

  it('copies via navigator.clipboard and resets copiedKey after timeout', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    const { mountPromise, getApi } = mountHost()
    await mountPromise
    const api = getApi()

    expect(await api.copy('hello', 'k1')).toBe(true)
    expect(writeText).toHaveBeenCalledWith('hello')
    expect(api.copiedKey.value).toBe('k1')

    vi.advanceTimersByTime(1500)
    expect(api.copiedKey.value).toBeNull()
  })

  it('returns false and cleans up temporary textarea when execCommand fallback returns false', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    })
    const execCommand = vi.fn().mockReturnValue(false)
    Object.defineProperty(document, 'execCommand', {
      value: execCommand,
      configurable: true,
    })

    const { mountPromise, getApi } = mountHost()
    await mountPromise
    const api = getApi()

    const textareaCountBefore = document.querySelectorAll('textarea').length
    expect(await api.copy('fallback-text', 'k2')).toBe(false)
    expect(execCommand).toHaveBeenCalledWith('copy')
    expect(api.copiedKey.value).toBeNull()
    expect(api.failedKey.value).toBe('k2')
    expect(document.querySelectorAll('textarea').length).toBe(textareaCountBefore)
  })

  it('falls back to execCommand when clipboard.writeText rejects', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Permission denied'))
    const execCommand = vi.fn(() => true)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    Object.defineProperty(document, 'execCommand', {
      value: execCommand,
      configurable: true,
    })

    const api = useCopyFeedback<'k3'>()
    expect(await api.copy('fallback-ok', 'k3')).toBe(true)
    expect(writeText).toHaveBeenCalledWith('fallback-ok')
    expect(execCommand).toHaveBeenCalledWith('copy')
    expect(api.copiedKey.value).toBe('k3')
    expect(api.failedKey.value).toBeNull()
  })
})
