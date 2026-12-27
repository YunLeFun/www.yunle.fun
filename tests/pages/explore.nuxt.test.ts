// @vitest-environment nuxt
import type { AppRecord } from '../../app/types/app'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { homePage } from '../../app/config/home'
import ExplorePage from '../../app/pages/explore.vue'

const h = vi.hoisted(() => ({
  getOfficialApps: vi.fn(),
  auth: {} as Record<string, unknown>,
}))

vi.mock('~/composables/usePublicApps', () => ({
  usePublicApps: () => ({ getOfficialApps: h.getOfficialApps }),
}))

vi.mock('~/composables/auth/useAuthSession', () => ({
  useTcbAuthSession: () => h.auth,
}))

function makeApp(slug: string, name: string): AppRecord {
  return {
    _id: slug,
    _openid: 'owner',
    ownerId: 'owner',
    ownerLogin: 'YunYouJun',
    name,
    slug,
    description: `${name} description`,
    emoji: '☁️',
    isPublic: true,
    createdAt: 1,
    updatedAt: 2,
  }
}

const apps = [
  makeApp('ai-sfc', 'AI 春联'),
  makeApp('fc', 'FC 红白机'),
]

describe('explore page', () => {
  beforeEach(() => {
    clearNuxtData('explore:official-apps')
    h.getOfficialApps.mockReset()
    h.getOfficialApps.mockResolvedValue(apps)
    h.auth = {
      checkAuthStatus: vi.fn().mockResolvedValue(undefined),
    }
  })

  it('queries public apps immediately without waiting for auth session bootstrap', async () => {
    let resolveApps!: (value: AppRecord[]) => void
    h.getOfficialApps.mockImplementationOnce(() => new Promise<AppRecord[]>((resolve) => {
      resolveApps = resolve
    }))
    const checkAuthStatus = vi.fn()
    h.auth = {
      checkAuthStatus,
    }
    useState<boolean>('auth_ready').value = false

    const wrapper = await mountSuspended(ExplorePage)
    await flushPromises()

    expect(checkAuthStatus).not.toHaveBeenCalled()
    expect(h.getOfficialApps).toHaveBeenCalledTimes(1)
    expect(wrapper.get('.app-explorer-hero__stats').attributes('aria-busy')).toBe('true')
    expect(wrapper.findAll('.app-explorer-hero__stats dd').slice(0, 2).map(item => item.text())).toEqual(['—', '—'])

    resolveApps(apps)
    await flushPromises()
    await nextTick()

    expect(wrapper.get('.app-explorer-hero__stats').attributes('aria-busy')).toBe('false')
    expect(wrapper.findAll('.app-explorer-hero__stats dd').slice(0, 2).map(item => item.text())).toEqual(['2', '2'])
    expect(wrapper.get('.cloud-train__carriage[data-app-id="saier"]').exists()).toBe(true)
  })

  it('keeps all service links in a disclosure separate from app filters', async () => {
    const wrapper = await mountSuspended(ExplorePage)
    await flushPromises()
    const services = wrapper.get('.app-explorer-page__section-header details')
    expect(services.attributes('open')).toBeUndefined()
    expect(services.get('summary').attributes('aria-label')).toBe('应用服务')
    expect(services.findAll('a').map(link => link.attributes('href'))).toEqual([
      '/home',
      '/recent',
      '/charts/weekly',
      '/apps',
      '/workshops',
      '/reports',
    ])
    const summary = services.get('summary')
    ;(services.element as HTMLDetailsElement).open = true
    await summary.trigger('keydown', { key: 'Escape' })
    expect(services.attributes('open')).toBeUndefined()
  })

  it('keeps the cloud train stable while filtering the public app grid', async () => {
    const wrapper = await mountSuspended(ExplorePage)
    await flushPromises()
    await nextTick()

    expect(h.getOfficialApps).toHaveBeenCalledTimes(1)
    expect(wrapper.get('.cloud-train__carriage[data-app-id="saier"]').exists()).toBe(true)
    expect(wrapper.find('section[aria-label="应用列表"] a[href="/u/yunyoujun/apps/ai-sfc"]').exists()).toBe(true)
    expect(wrapper.find('section[aria-label="应用列表"] a[href="/u/yunyoujun/apps/fc"]').exists()).toBe(true)

    await wrapper.get('input[type="search"]').setValue('AI')
    await nextTick()

    expect(wrapper.get('.cloud-train__carriage[data-app-id="saier"]').exists()).toBe(true)
    expect(wrapper.find('section[aria-label="应用列表"] a[href="/u/yunyoujun/apps/ai-sfc"]').exists()).toBe(true)
    expect(wrapper.find('section[aria-label="应用列表"] a[href="/u/yunyoujun/apps/fc"]').exists()).toBe(false)

    await wrapper.get('input[type="search"]').setValue('')
    await wrapper.get('[data-category="play"]').trigger('click')
    await nextTick()

    expect(wrapper.get('.cloud-train__carriage[data-app-id="saier"]').exists()).toBe(true)
    expect(wrapper.find('section[aria-label="应用列表"] a[href="/u/yunyoujun/apps/ai-sfc"]').exists()).toBe(false)
    expect(wrapper.find('section[aria-label="应用列表"] a[href="/u/yunyoujun/apps/fc"]').exists()).toBe(true)
  })

  it('retries loading after a transient error', async () => {
    h.getOfficialApps
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(apps)

    const wrapper = await mountSuspended(ExplorePage)
    await flushPromises()
    await nextTick()

    await wrapper.get('[data-testid="retry-apps"]').trigger('click')
    await flushPromises()
    await nextTick()

    expect(h.getOfficialApps).toHaveBeenCalledTimes(2)
    expect(wrapper.find('section[aria-label="应用列表"] a[href="/u/yunyoujun/apps/ai-sfc"]').exists()).toBe(true)
  })

  it('uses the public atlas as the homepage exploration entry', () => {
    expect(homePage.hero.action).toMatchObject({ to: '/explore' })
    expect(homePage.hero.action).not.toHaveProperty('target')
  })
})
