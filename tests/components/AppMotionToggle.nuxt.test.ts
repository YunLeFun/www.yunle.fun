// @vitest-environment nuxt
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AppMotionToggle from '../../app/components/AppMotionToggle.vue'
import { MOTION_PAUSED_VALUE, MOTION_PREFERENCE_STORAGE_KEY } from '../../app/composables/useMotionPreference'

describe('app motion toggle', () => {
  beforeEach(() => {
    localStorage.clear()
    delete document.documentElement.dataset.motion
    useState<boolean>('motion_preference_os_reduced', () => false).value = false
    useState<boolean>('motion_preference_user_paused', () => false).value = false
    vi.spyOn(window, 'matchMedia').mockImplementation(query => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('toggles aria-pressed, accessible label, localStorage, and html[data-motion]', async () => {
    const wrapper = await mountSuspended(AppMotionToggle)
    const button = wrapper.get('button[data-slot="button"]')

    expect(button.attributes('type')).toBe('button')
    expect(button.attributes('aria-pressed')).toBe('false')
    expect(button.attributes('aria-label')).toBe('暂停动画')
    expect(button.classes()).toContain('min-h-11')
    expect(button.classes()).toContain('min-w-11')
    expect(document.documentElement.dataset.motion).toBeUndefined()

    await button.trigger('click')
    expect(button.attributes('aria-pressed')).toBe('true')
    expect(button.attributes('aria-label')).toBe('已暂停动画，点击恢复动画')
    expect(button.text()).toContain('已暂停动画')
    expect(localStorage.getItem(MOTION_PREFERENCE_STORAGE_KEY)).toBe(MOTION_PAUSED_VALUE)
    expect(document.documentElement.dataset.motion).toBe(MOTION_PAUSED_VALUE)

    await button.trigger('click')
    expect(button.attributes('aria-pressed')).toBe('false')
    expect(button.attributes('aria-label')).toBe('暂停动画')
    expect(localStorage.getItem(MOTION_PREFERENCE_STORAGE_KEY)).toBeNull()
    expect(document.documentElement.dataset.motion).toBeUndefined()
  })
})
