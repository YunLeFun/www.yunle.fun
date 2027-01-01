// @vitest-environment nuxt
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  MOTION_PAUSED_VALUE,
  MOTION_PREFERENCE_STORAGE_KEY,
  useMotionPreference,
} from '../../app/composables/useMotionPreference'

function mockReducedMotion(matches: boolean) {
  return vi.spyOn(window, 'matchMedia').mockImplementation(query => ({
    matches: query === '(prefers-reduced-motion: reduce)' ? matches : false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
}

describe('useMotionPreference', () => {
  beforeEach(() => {
    localStorage.clear()
    delete document.documentElement.dataset.motion
    useState<boolean>('motion_preference_os_reduced', () => false).value = false
    useState<boolean>('motion_preference_user_paused', () => false).value = false
    mockReducedMotion(false)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('toggles user motion pause, persists to localStorage, and updates html[data-motion]', () => {
    const { isPaused, userPaused, toggleMotion } = useMotionPreference()

    expect(isPaused.value).toBe(false)
    expect(userPaused.value).toBe(false)
    expect(document.documentElement.dataset.motion).toBeUndefined()

    toggleMotion()
    expect(userPaused.value).toBe(true)
    expect(isPaused.value).toBe(true)
    expect(localStorage.getItem(MOTION_PREFERENCE_STORAGE_KEY)).toBe(MOTION_PAUSED_VALUE)
    expect(document.documentElement.dataset.motion).toBe(MOTION_PAUSED_VALUE)

    toggleMotion()
    expect(userPaused.value).toBe(false)
    expect(isPaused.value).toBe(false)
    expect(localStorage.getItem(MOTION_PREFERENCE_STORAGE_KEY)).toBeNull()
    expect(document.documentElement.dataset.motion).toBeUndefined()
  })

  it('restores saved localStorage preference and combines with OS prefers-reduced-motion', () => {
    localStorage.setItem(MOTION_PREFERENCE_STORAGE_KEY, MOTION_PAUSED_VALUE)
    const { isPaused, osReduced, userPaused, restorePreference, setPaused, syncOsReducedMotion } = useMotionPreference()

    restorePreference()
    expect(userPaused.value).toBe(true)
    expect(isPaused.value).toBe(true)
    expect(document.documentElement.dataset.motion).toBe(MOTION_PAUSED_VALUE)

    setPaused(false)
    expect(isPaused.value).toBe(false)
    expect(document.documentElement.dataset.motion).toBeUndefined()

    mockReducedMotion(true)
    restorePreference()
    expect(osReduced.value).toBe(true)
    expect(userPaused.value).toBe(false)
    expect(isPaused.value).toBe(true)
    expect(document.documentElement.dataset.motion).toBe(MOTION_PAUSED_VALUE)

    syncOsReducedMotion(false)
    expect(osReduced.value).toBe(false)
    expect(isPaused.value).toBe(false)
    expect(document.documentElement.dataset.motion).toBeUndefined()
  })

  it('ignores invalid stored values and falls back to in-memory state when localStorage throws', () => {
    localStorage.setItem(MOTION_PREFERENCE_STORAGE_KEY, 'unexpected')
    const { isPaused, restorePreference, setPaused } = useMotionPreference()

    restorePreference()
    expect(isPaused.value).toBe(false)

    const getItemSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })

    expect(() => restorePreference()).not.toThrow()
    expect(() => setPaused(true)).not.toThrow()
    expect(isPaused.value).toBe(true)
    expect(document.documentElement.dataset.motion).toBe(MOTION_PAUSED_VALUE)

    getItemSpy.mockRestore()
    setItemSpy.mockRestore()
  })

  it('handles a throwing window.localStorage getter gracefully', () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'localStorage')
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Blocked', 'SecurityError')
      },
    })

    try {
      const { isPaused, restorePreference, setPaused } = useMotionPreference()
      expect(() => restorePreference()).not.toThrow()
      expect(isPaused.value).toBe(false)
      expect(() => setPaused(true)).not.toThrow()
      expect(isPaused.value).toBe(true)
      expect(document.documentElement.dataset.motion).toBe(MOTION_PAUSED_VALUE)
    }
    finally {
      if (originalDescriptor)
        Object.defineProperty(window, 'localStorage', originalDescriptor)
    }
  })
})
