// @vitest-environment nuxt
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SKY_PHASE_STORAGE_KEY, useSkyPhase } from '../../app/composables/useSkyPhase'

describe('useSkyPhase', () => {
  beforeEach(() => {
    sessionStorage.clear()
    delete document.documentElement.dataset.skyPhase
    useState<string | null>('sky_phase_override', () => null).value = null
    useState<string>('sky_phase_auto', () => 'day').value = 'day'
  })

  it('syncs automatic phase without overriding manual selection', () => {
    const { activePhase, autoPhase, isManual, setPhase, syncAutoPhase } = useSkyPhase()

    syncAutoPhase(6)
    expect(autoPhase.value).toBe('dawn')
    expect(activePhase.value).toBe('dawn')
    expect(isManual.value).toBe(false)
    expect(document.documentElement.dataset.skyPhase).toBe('dawn')

    setPhase('night')
    expect(isManual.value).toBe(true)
    expect(activePhase.value).toBe('night')
    expect(sessionStorage.getItem(SKY_PHASE_STORAGE_KEY)).toBe('night')
    expect(document.documentElement.dataset.skyPhase).toBe('night')

    // Auto sync updates autoPhase in the background but keeps manual override active.
    syncAutoPhase(12)
    expect(autoPhase.value).toBe('day')
    expect(activePhase.value).toBe('night')
    expect(document.documentElement.dataset.skyPhase).toBe('night')

    // Clicking the same manual phase again resets back to real-time auto phase.
    setPhase('night')
    expect(isManual.value).toBe(false)
    expect(activePhase.value).toBe('day')
    expect(sessionStorage.getItem(SKY_PHASE_STORAGE_KEY)).toBeNull()
    expect(document.documentElement.dataset.skyPhase).toBe('day')
  })

  it('restores valid session override and ignores invalid or blocked storage', () => {
    sessionStorage.setItem(SKY_PHASE_STORAGE_KEY, 'golden')
    const { activePhase, isManual, restoreOverride, setPhase } = useSkyPhase()

    restoreOverride()
    expect(isManual.value).toBe(true)
    expect(activePhase.value).toBe('golden')

    sessionStorage.setItem(SKY_PHASE_STORAGE_KEY, 'invalid-phase')
    restoreOverride()
    expect(isManual.value).toBe(false)

    const getItemSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })

    expect(() => restoreOverride()).not.toThrow()
    expect(() => setPhase('dawn')).not.toThrow()
    expect(activePhase.value).toBe('dawn')

    getItemSpy.mockRestore()
    setItemSpy.mockRestore()
  })

  it('handles a throwing window.sessionStorage getter without failing mount or phase toggle', () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'sessionStorage')
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      get() {
        throw new DOMException('Blocked', 'SecurityError')
      },
    })

    try {
      const { activePhase, isManual, restoreOverride, setPhase } = useSkyPhase()
      expect(() => restoreOverride()).not.toThrow()
      expect(isManual.value).toBe(false)
      expect(() => setPhase('golden')).not.toThrow()
      expect(activePhase.value).toBe('golden')
      expect(document.documentElement.dataset.skyPhase).toBe('golden')
    }
    finally {
      if (originalDescriptor)
        Object.defineProperty(window, 'sessionStorage', originalDescriptor)
    }
  })
})
