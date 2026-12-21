// @vitest-environment nuxt
import { mockComponent, mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, nextTick, ref } from 'vue'
import PricingPage from '../../app/pages/pricing.vue'

const h = vi.hoisted(() => ({
  sessionLoggedIn: null as ReturnType<typeof ref<boolean>> | null,
  sessionReady: null as ReturnType<typeof ref<boolean>> | null,
}))

mockNuxtImport('useUserSession', () => () => ({
  ready: computed(() => h.sessionReady?.value ?? true),
  loggedIn: computed(() => h.sessionLoggedIn?.value ?? false),
  user: computed(() => (h.sessionLoggedIn?.value ? { uid: 'uid-pricing' } : null)),
  session: ref(null),
  fetch: vi.fn(async () => {}),
  clear: vi.fn(async () => {}),
  openInPopup: vi.fn(),
}))

mockComponent('PricingMembershipProbe', {
  template: '<div data-testid="pricing-membership-probe" />',
})

mockComponent('PricingPaymentController', {
  template: '<div data-testid="pricing-payment-controller" />',
})

describe('pricing membership probe gate', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    sessionStorage.clear()
    h.sessionReady = ref(true)
    h.sessionLoggedIn = ref(false)
    useState<{ id?: string } | null>('auth_user', () => null).value = null
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('does not mount PricingMembershipProbe for anonymous guests even after 2s', async () => {
    const wrapper = await mountSuspended(PricingPage)
    await vi.advanceTimersByTimeAsync(2_000)
    await flushPromises()
    await nextTick()

    expect(wrapper.get('a[href="/wallet?asset=ai-points"]').text()).toContain('AI 点数')
    expect(wrapper.find('[data-testid="pricing-membership-probe"]').exists()).toBe(false)
  })

  it('mounts PricingMembershipProbe once a restorable cookie session appears after 2s', async () => {
    const wrapper = await mountSuspended(PricingPage)
    await vi.advanceTimersByTimeAsync(2_000)
    await flushPromises()
    await nextTick()
    expect(wrapper.find('[data-testid="pricing-membership-probe"]').exists()).toBe(false)

    h.sessionLoggedIn!.value = true
    await flushPromises()
    await nextTick()

    expect(wrapper.find('[data-testid="pricing-membership-probe"]').exists()).toBe(true)
  })
})
