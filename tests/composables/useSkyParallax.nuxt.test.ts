// @vitest-environment nuxt
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, isReadonly, nextTick, shallowRef } from 'vue'
import { useSkyParallax } from '../../app/composables/useSkyParallax'

describe('useSkyParallax', () => {
  let rafQueue: FrameRequestCallback[] = []
  let rafSpy: ReturnType<typeof vi.spyOn>
  let cancelRafSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    rafQueue = []
    rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb)
      return rafQueue.length
    })
    cancelRafSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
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
    rafSpy.mockRestore()
    cancelRafSpy.mockRestore()
    vi.restoreAllMocks()
  })

  it('writes parallax CSS vars only to styleTarget and deduplicates unchanged writes', async () => {
    const TargetHost = defineComponent({
      setup() {
        const hero = shallowRef<HTMLElement | null>(null)
        const scene = shallowRef<HTMLElement | null>(null)
        useSkyParallax(hero, scene)
        return { hero, scene }
      },
      template: '<section ref="hero"><div ref="scene" /></section>',
    })

    const wrapper = mount(TargetHost, { attachTo: document.body })
    await nextTick()
    const heroEl = wrapper.find('section').element as HTMLElement
    const sceneEl = wrapper.find('div').element as HTMLElement

    vi.spyOn(heroEl, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: -40,
      width: 1000,
      height: 500,
      right: 1000,
      bottom: 460,
      x: 0,
      y: -40,
      toJSON: () => ({}),
    } as DOMRect)

    const setScenePropSpy = vi.spyOn(sceneEl.style, 'setProperty')
    const setHeroPropSpy = vi.spyOn(heroEl.style, 'setProperty')

    // Trigger pointermove -> schedules write on sceneEl only
    const moveEvent = new MouseEvent('pointermove', { clientX: 750, clientY: 250 })
    Object.defineProperty(moveEvent, 'pointerType', { value: 'mouse' })
    heroEl.dispatchEvent(moveEvent)

    expect(rafQueue.length).toBeGreaterThan(0)
    rafQueue.splice(0).forEach(cb => cb(16))

    expect(setHeroPropSpy).not.toHaveBeenCalled()
    expect(sceneEl.style.getPropertyValue('--px')).toBe('0.50')
    expect(sceneEl.style.getPropertyValue('--py')).toBe('0.16')
    expect(sceneEl.style.getPropertyValue('--scroll')).toBe('40.0')

    setScenePropSpy.mockClear()

    // Sub-step jitter within the same quantized 0.01 bucket does not trigger redundant setProperty writes
    const tinyMove = new MouseEvent('pointermove', { clientX: 751, clientY: 250 })
    Object.defineProperty(tinyMove, 'pointerType', { value: 'mouse' })
    heroEl.dispatchEvent(tinyMove)
    rafQueue.splice(0).forEach(cb => cb(32))

    expect(setScenePropSpy).not.toHaveBeenCalled()

    // Scroll updates --scroll only without touching --px / --py
    vi.spyOn(heroEl, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: -120,
      width: 1000,
      height: 500,
      right: 1000,
      bottom: 380,
      x: 0,
      y: -120,
      toJSON: () => ({}),
    } as DOMRect)
    window.dispatchEvent(new Event('scroll'))
    rafQueue.splice(0).forEach(cb => cb(48))

    expect(setScenePropSpy).toHaveBeenCalledTimes(1)
    expect(setScenePropSpy).toHaveBeenCalledWith('--scroll', '120.0')

    wrapper.unmount()
  })

  it('exposes a read-only isVisible ref that updates with IntersectionObserver', async () => {
    let observerCallback: IntersectionObserverCallback | undefined
    class MockIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        observerCallback = cb
      }

      observe() {}
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)

    let exposedVisible: ReturnType<typeof useSkyParallax>['isVisible'] | undefined
    const TargetHost = defineComponent({
      setup() {
        const hero = shallowRef<HTMLElement | null>(null)
        const { isVisible } = useSkyParallax(hero)
        exposedVisible = isVisible
        return { hero }
      },
      template: '<section ref="hero" />',
    })

    const wrapper = mount(TargetHost, { attachTo: document.body })
    await nextTick()

    expect(exposedVisible).toBeDefined()
    expect(isReadonly(exposedVisible!)).toBe(true)
    expect(exposedVisible!.value).toBe(true)

    observerCallback?.(
      [{ isIntersecting: false } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    )
    await nextTick()
    expect(exposedVisible!.value).toBe(false)

    observerCallback?.(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    )
    await nextTick()
    expect(exposedVisible!.value).toBe(true)

    vi.unstubAllGlobals()
    wrapper.unmount()
  })
})
