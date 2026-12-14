// @vitest-environment nuxt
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

  it.each(['/explore', '/explore/'])('renders the cloud sky for explore route %s without canvas', async (route) => {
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
    expect(sky.attributes('data-journey')).toBe('/explore')
    expect(wrapper.find('canvas').exists()).toBe(false)
  })

  it('reuses the exact same .cloud-journey DOM node when navigating from / to /explore', async () => {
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

    setRoute('/explore')
    await nextTick()
    await flushPromises()

    const nextSky = wrapper.get('.cloud-journey')
    expect(nextSky.element).toBe(initialSkyEl)
    expect(nextSky.attributes('data-journey')).toBe('/explore')
    expect(wrapper.get('#main-content').classes()).toContain('site-main--sky')
    expect(wrapper.get('#main-content').classes()).not.toContain('site-main--home-bleed')
  })
})
