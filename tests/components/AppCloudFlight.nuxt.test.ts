// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick, shallowRef } from 'vue'
import AppCloudFlight from '../../app/components/apps/AppCloudFlight.vue'
import { ssoExplorerApps } from '../../app/config/sso-explorer'

const h = vi.hoisted(() => ({
  intersection: null as null | ((entries: Array<{ isIntersecting: boolean }>) => void),
}))
mockNuxtImport('useIntersectionObserver', () => (_target, callback) => {
  h.intersection = callback
  return { stop: vi.fn() }
})
mockNuxtImport('useDocumentVisibility', () => () => shallowRef('visible'))
const wide = shallowRef(false)
mockNuxtImport('useMediaQuery', () => () => wide)

const wrappers: Awaited<ReturnType<typeof mountSuspended>>[] = []
async function setup(reducedMotion = false) {
  const wrapper = await mountSuspended(AppCloudFlight, {
    props: {
      apps: ssoExplorerApps,
      account: { status: 'guest', displayName: '云乐坊账号', to: '/login?redirect=%2Fexplore' },
      reducedMotion,
    },
  })
  wrappers.push(wrapper)
  return wrapper
}
afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  wide.value = false
  vi.useRealTimers()
})

describe('cloud flight', () => {
  it('keeps the selected destination reachable when resizing and on a short final page', async () => {
    const wrapper = await setup(true)
    expect(wrapper.get('.cloud-flight__trail').attributes('aria-hidden')).toBe('true')
    await wrapper.get('[aria-label="上一班应用"]').trigger('click')
    wide.value = true
    await nextTick()
    expect(wrapper.get('.cloud-flight__destination').attributes('data-app-id')).toBe(ssoExplorerApps.at(-1)!.appId)
    await wrapper.get('[aria-label="下一班应用"]').trigger('click')
    const links = wrapper.findAll('.cloud-flight__destination')
    expect(links).toHaveLength(3)
    await links[2]!.trigger('focus')
    wide.value = false
    await nextTick()
    expect(wrapper.get('.cloud-flight__destination').attributes('data-app-id')).toBe(ssoExplorerApps[2]!.appId)
  })

  it('makes every registered app reachable, wraps both ways and keeps ordinary external links', async () => {
    const wrapper = await setup(true)
    for (const app of ssoExplorerApps) {
      const link = wrapper.get('.cloud-flight__destination')
      expect(link.attributes('data-app-id')).toBe(app.appId)
      expect(link.attributes('href')).toBe(app.origin)
      expect(link.attributes('target')).toBe('_blank')
      expect(link.attributes('rel')).toContain('noopener')
      expect(link.text()).toContain(app.name)
      await wrapper.get('[aria-label="下一班应用"]').trigger('click')
    }
    expect(wrapper.get('.cloud-flight__destination').attributes('data-app-id')).toBe(ssoExplorerApps[0]!.appId)
    await wrapper.get('[aria-label="上一班应用"]').trigger('click')
    expect(wrapper.get('.cloud-flight__destination').attributes('data-app-id')).toBe(ssoExplorerApps.at(-1)!.appId)
    expect(wrapper.get('.cloud-flight__account').attributes('href')).toContain('/login?redirect=%2Fexplore')
    await wrapper.get('.cloud-flight__all').trigger('click')
    expect(wrapper.emitted('scrollToGrid')).toHaveLength(1)
  })

  it('only advances in view and pauses for hover, focus and explicit pause', async () => {
    const wrapper = await setup()
    vi.useFakeTimers()
    const current = () => wrapper.get('.cloud-flight__destination').attributes('data-app-id')
    await vi.advanceTimersByTimeAsync(7000)
    expect(current()).toBe(ssoExplorerApps[0]!.appId)
    h.intersection?.([{ isIntersecting: true }])
    await nextTick()
    await vi.advanceTimersByTimeAsync(6500)
    expect(current()).toBe(ssoExplorerApps[1]!.appId)
    for (const event of ['mouseenter', 'focusin']) {
      await wrapper.trigger(event)
      await vi.advanceTimersByTimeAsync(7000)
      expect(current()).toBe(ssoExplorerApps[1]!.appId)
      await wrapper.trigger(event === 'mouseenter' ? 'mouseleave' : 'focusout')
    }
    const control = wrapper.get('[aria-label="暂停应用轮播"]')
    await wrapper.trigger('mouseenter')
    await control.trigger('focusin')
    await control.trigger('click')
    await vi.advanceTimersByTimeAsync(7000)
    expect(current()).toBe(ssoExplorerApps[1]!.appId)
    await wrapper.get('[aria-label="播放应用轮播"]').trigger('click')
    await vi.advanceTimersByTimeAsync(6500)
    expect(current()).toBe(ssoExplorerApps[2]!.appId)
    await wrapper.get('.cloud-flight__destination').trigger('mouseenter')
    await vi.advanceTimersByTimeAsync(7000)
    expect(current()).toBe(ssoExplorerApps[2]!.appId)
    await wrapper.trigger('mouseleave')
    h.intersection?.([{ isIntersecting: false }])
    await nextTick()
    await vi.advanceTimersByTimeAsync(7000)
    expect(current()).toBe(ssoExplorerApps[2]!.appId)
  })

  it('keeps reduced-motion mode static while allowing manual browsing', async () => {
    const wrapper = await setup(true)
    vi.useFakeTimers()
    h.intersection?.([{ isIntersecting: true }])
    await nextTick()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(wrapper.get('.cloud-flight__destination').attributes('data-app-id')).toBe(ssoExplorerApps[0]!.appId)
    expect(wrapper.find('[aria-label="暂停应用轮播"]').exists()).toBe(false)
    await wrapper.get('[aria-label="下一班应用"]').trigger('click')
    expect(wrapper.get('.cloud-flight__destination').attributes('data-app-id')).toBe(ssoExplorerApps[1]!.appId)
  })

  it('pauses automatic advances and animations when site-wide motion preference is paused', async () => {
    const { setPaused } = useMotionPreference()
    setPaused(false)
    const wrapper = await setup(false)
    vi.useFakeTimers()
    h.intersection?.([{ isIntersecting: true }])
    await nextTick()

    expect(wrapper.get('[aria-label="暂停应用轮播"]').attributes('aria-pressed')).toBe('false')

    setPaused(true)
    await nextTick()
    expect(wrapper.get('.cloud-flight').classes()).toContain('is-paused')
    expect(wrapper.get('.cloud-flight').classes()).toContain('is-static')
    await vi.advanceTimersByTimeAsync(20_000)
    expect(wrapper.get('.cloud-flight__destination').attributes('data-app-id')).toBe(ssoExplorerApps[0]!.appId)

    // Manual navigation remains responsive while paused.
    await wrapper.get('[aria-label="下一班应用"]').trigger('click')
    expect(wrapper.get('.cloud-flight__destination').attributes('data-app-id')).toBe(ssoExplorerApps[1]!.appId)
    setPaused(false)
  })
})
