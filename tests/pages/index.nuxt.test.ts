// @vitest-environment nuxt
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import IndexPage from '../../app/pages/index.vue'

const h = vi.hoisted(() => ({
  useTcbAuthSession: vi.fn(),
}))

vi.mock('~/composables/auth/useAuthSession', () => ({
  useTcbAuthSession: h.useTcbAuthSession,
}))

const globalStubs = {
  LazyHomeHeroSky: true,
  LazyHomeHeroBalloons: true,
  LazyHomeSkyPhaseDial: true,
  LazyHomeJourney: true,
  LazyHomeCta: true,
  LazyHomeAppShowcase: {
    template: '<div />',
  },
  AppContainer: {
    template: '<div><slot /></div>',
  },
  Icon: true,
  NuxtLink: {
    props: ['to'],
    template: '<a :href="to"><slot /></a>',
  },
}

describe('homepage account actions', () => {
  beforeEach(() => {
    h.useTcbAuthSession.mockClear()
    useState<boolean>('auth_ready', () => false).value = false
    useState<{ id?: string } | null>('auth_user', () => null).value = null
  })

  it('has one ticket to explore and four direct task links before the gallery loads', async () => {
    const wrapper = await mountSuspended(IndexPage, {
      global: { stubs: globalStubs },
    })

    const hero = wrapper.get('.home-hero__actions')
    expect(hero.findAll('a')).toHaveLength(1)
    expect(hero.get('a[data-cloud-link]').attributes('href')).toBe('/explore')
    expect(hero.text()).toContain('无需注册')
    expect(wrapper.findAll('.quick-apps li a')).toHaveLength(4)
    for (const link of wrapper.findAll('.quick-apps li a')) {
      expect(link.attributes('target')).toBe('_blank')
      expect(link.attributes('rel')).toContain('noopener')
    }
  })

  it('keeps the ticket stable while switching between the profile link and guest hint', async () => {
    useState<boolean>('auth_ready').value = true
    useState<{ id: string } | null>('auth_user').value = { id: 'user-1' }

    const wrapper = await mountSuspended(IndexPage, {
      global: { stubs: globalStubs },
    })

    expect(wrapper.findAll('a[href="/signup"]')).toHaveLength(0)
    expect(wrapper.findAll('a[href="/profile"]').length).toBeGreaterThan(0)
    expect(wrapper.text()).not.toContain('创建账号')
    expect(h.useTcbAuthSession).not.toHaveBeenCalled()

    useState<boolean>('auth_ready').value = false
    await nextTick()

    expect(wrapper.findAll('a[href="/signup"]')).toHaveLength(0)
    expect(wrapper.findAll('a[href="/profile"]')).toHaveLength(0)
    expect(wrapper.text()).not.toContain('创建账号')

    useState<{ id: string } | null>('auth_user').value = null
    useState<boolean>('auth_ready').value = true
    await nextTick()

    const hero = wrapper.get('.home-hero__actions')
    expect(hero.find('a[href="/signup"]').exists()).toBe(false)
    expect(hero.get('a[data-cloud-link]').text()).toContain('浏览应用')
    expect(hero.text()).toContain('无需注册')
  }, 15_000)
})
