// @vitest-environment nuxt
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick, reactive } from 'vue'
import DefaultLayout from '../../app/layouts/default.vue'

const routeState = vi.hoisted(() => ({
  current: null as null | { path: string },
}))

mockNuxtImport('useRoute', () => () => {
  routeState.current ??= reactive({ path: '/' })
  return routeState.current
})

const wrappers: Awaited<ReturnType<typeof mountSuspended>>[] = []

function setRoute(path: string) {
  routeState.current ??= reactive({ path })
  routeState.current.path = path
}

afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  setRoute('/')
})

describe('cloud journey pure css/svg sky', () => {
  it('omits the cloud sky backdrop on non-journey routes', async () => {
    const route = '/docs/getting-started'
    setRoute(route)
    const wrapper = await mountSuspended(DefaultLayout, {
      route,
      global: {
        stubs: { AppHeader: true, SiteAnnouncement: true, AppFooter: true },
      },
    })
    wrappers.push(wrapper)
    await flushPromises()

    expect(wrapper.get('#main-content').classes()).not.toContain('site-main--sky')
    expect(wrapper.find('.cloud-journey').exists()).toBe(false)
    expect(wrapper.find('canvas').exists()).toBe(false)
  }, 15_000)

  it('renders a persistent pure css/svg cloud sky on / without canvas elements', async () => {
    setRoute('/')
    const wrapper = await mountSuspended(DefaultLayout, {
      route: '/',
      global: {
        stubs: { AppHeader: true, SiteAnnouncement: true, AppFooter: true },
      },
    })
    wrappers.push(wrapper)
    await flushPromises()

    const main = wrapper.get('#main-content')
    const sky = wrapper.get('.cloud-journey')
    expect(main.classes()).toContain('site-main--sky')
    expect(main.classes()).toContain('site-main--home-bleed')
    expect(sky.attributes('data-journey')).toBe('/')
    expect(sky.attributes('aria-hidden')).toBe('true')
    expect(wrapper.find('canvas').exists()).toBe(false)
  })

  it.each(['/apps', '/apps/'])('renders the cloud sky for apps route %s without canvas', async (route) => {
    setRoute(route)
    const wrapper = await mountSuspended(DefaultLayout, {
      route,
      global: {
        stubs: { AppHeader: true, SiteAnnouncement: true, AppFooter: true },
      },
    })
    wrappers.push(wrapper)
    await flushPromises()

    const main = wrapper.get('#main-content')
    const sky = wrapper.get('.cloud-journey')
    expect(main.classes()).toContain('site-main--sky')
    expect(main.classes()).not.toContain('site-main--home-bleed')
    expect(sky.attributes('data-journey')).toBe('/apps')
    expect(wrapper.find('canvas').exists()).toBe(false)
  })

  it('reuses the exact same .cloud-journey DOM node when navigating from / to /apps', async () => {
    setRoute('/')
    const wrapper = await mountSuspended(DefaultLayout, {
      route: '/',
      global: {
        stubs: { AppHeader: true, SiteAnnouncement: true, AppFooter: true },
      },
    })
    wrappers.push(wrapper)
    await flushPromises()

    const initialSkyEl = wrapper.get('.cloud-journey').element
    expect(initialSkyEl.getAttribute('data-journey')).toBe('/')

    setRoute('/apps')
    await nextTick()
    await flushPromises()

    const nextSky = wrapper.get('.cloud-journey')
    expect(nextSky.element).toBe(initialSkyEl)
    expect(nextSky.attributes('data-journey')).toBe('/apps')
    expect(wrapper.get('#main-content').classes()).toContain('site-main--sky')
    expect(wrapper.get('#main-content').classes()).not.toContain('site-main--home-bleed')
  })

  it('hydrates CloudJourneySky on visibility and toggles .is-paused when scrolled offscreen', async () => {
    const layoutSource = await readFile(resolve(process.cwd(), 'app/layouts/default.vue'), 'utf8')
    expect(layoutSource).toContain('<LazyCloudsCloudJourneySky')
    expect(layoutSource).toContain('hydrate-on-visible')
    expect(layoutSource).not.toMatch(/<LazyCloudsCloudJourneySky[^>]*hydrate-on-interaction/)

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

    try {
      setRoute('/')
      const wrapper = await mountSuspended(DefaultLayout, {
        route: '/',
        global: {
          stubs: { AppHeader: true, SiteAnnouncement: true, AppFooter: true },
        },
      })
      wrappers.push(wrapper)
      await flushPromises()

      const sky = wrapper.get('.cloud-journey')
      expect(sky.classes()).not.toContain('is-paused')

      observerCallback?.(
        [{ isIntersecting: false } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      )
      await nextTick()
      expect(sky.classes()).toContain('is-paused')

      observerCallback?.(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      )
      await nextTick()
      expect(sky.classes()).not.toContain('is-paused')
    }
    finally {
      vi.unstubAllGlobals()
    }
  })
})
