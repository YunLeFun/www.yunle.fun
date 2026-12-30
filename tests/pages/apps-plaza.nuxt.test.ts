// @vitest-environment nuxt
import type { AppRecord } from '../../app/types/app'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import AppsHubPage from '../../app/pages/apps/index.vue'
import { clearPublicAppsClientCache } from '../../app/utils/public-apps-client'

const h = vi.hoisted(() => ({
  getOfficialApps: vi.fn(),
  getRemovedCuratedSlugs: vi.fn(),
}))

vi.mock('~/composables/usePublicApps', () => ({
  usePublicApps: () => ({
    getOfficialApps: h.getOfficialApps,
    getRemovedCuratedSlugs: h.getRemovedCuratedSlugs,
  }),
}))

function makeApp(slug: string, name: string, overrides: Partial<AppRecord> = {}): AppRecord {
  return {
    _id: slug,
    _openid: 'owner',
    ownerId: 'owner',
    ownerLogin: 'YunLeFun',
    marketShortName: slug,
    name,
    slug,
    description: `${name} description`,
    websiteUrl: `https://${slug}.yunle.fun`,
    emoji: '☁️',
    isOfficial: true,
    isPublic: true,
    audience: 'public',
    publicationStatus: 'published',
    createdAt: 1,
    updatedAt: 2,
    ...overrides,
  }
}

const catalog = [
  makeApp('cook', '云食册'),
  makeApp('todo', '云待办'),
  makeApp('pad', '云板', { clients: { web: false } }),
  makeApp('ai-sfc', 'AI 春联'),
  makeApp('fc', 'FC 红白机'),
  makeApp('yunjian', '云栈'),
]

describe('unified tiered /apps hub', () => {
  beforeEach(() => {
    clearNuxtData('apps:official-apps')
    clearNuxtState('apps:removed-curated-slugs')
    clearPublicAppsClientCache()
    h.getOfficialApps.mockReset().mockResolvedValue(catalog)
    h.getRemovedCuratedSlugs.mockReset().mockResolvedValue([])
  })

  it('renders flagship products and cloud apps in separate non-overlapping sections with cloud flight below flagships', async () => {
    const wrapper = await mountSuspended(AppsHubPage)
    await flushPromises()
    await nextTick()

    expect(wrapper.find('h1').text()).toBe('应用')
    const flagship = wrapper.get('[data-testid="apps-flagship-section"]')
    const cloud = wrapper.get('[data-testid="apps-cloud-section"]')

    // Flagships include all 3 groups and yunyan without fake changelog link
    expect(flagship.text()).toContain('生活与效率')
    expect(flagship.text()).toContain('创作工坊')
    expect(flagship.text()).toContain('开发者产品')
    expect(flagship.text()).toContain('云言')
    expect(flagship.text()).toContain('打开 Kotodama 后台')
    expect(flagship.find('a[href="/apps/yunyan"]').exists()).toBe(true)
    expect(flagship.find('a[href="/apps/yunyan/changelog"]').exists()).toBe(false)
    expect(flagship.find('a[href="/apps/todo/changelog"]').exists()).toBe(true)

    // Cloud apps exclude curated flagships and native-only pad
    expect(cloud.find('a[href="/apps/ai-sfc"]').exists()).toBe(true)
    expect(cloud.find('a[href="/apps/fc"]').exists()).toBe(true)
    expect(cloud.find('a[href="/apps/yunjian"]').exists()).toBe(true)
    expect(cloud.find('a[href="/apps/cook"]').exists()).toBe(false)
    expect(cloud.find('a[href="/apps/todo"]').exists()).toBe(false)
    expect(cloud.find('a[href="/apps/pad"]').exists()).toBe(false)

    // Cloud flight sits between flagships and cloud apps
    expect(wrapper.get('.apps-flight-link').attributes('href')).toBe('#cloud-flight')
    expect(wrapper.get('#cloud-flight').text()).toContain('云端直飞')
    expect(wrapper.get('.cloud-flight__destination[data-app-id="saier"]').exists()).toBe(true)
  })

  it('keeps service links in a disclosure separate from app filters', async () => {
    const wrapper = await mountSuspended(AppsHubPage)
    await flushPromises()
    const services = wrapper.get('.apps-hub-page__header details')
    expect(services.attributes('open')).toBeUndefined()
    expect(services.get('summary').attributes('aria-label')).toBe('应用服务')
    expect(services.findAll('a').map(link => link.attributes('href'))).toEqual([
      '/home',
      '/recent',
      '/charts/weekly',
      '/profile/apps',
      '/workshops',
      '/reports',
    ])
    const summary = services.get('summary')
    ;(services.element as HTMLDetailsElement).open = true
    await summary.trigger('keydown', { key: 'Escape' })
    expect(services.attributes('open')).toBeUndefined()
  })

  it('keeps products and search results outside the sky when quick searches change its height', async () => {
    const wrapper = await mountSuspended(AppsHubPage)
    await flushPromises()
    const sky = wrapper.get('.apps-hub-page__sky')
    const directory = wrapper.get('.apps-hub-page__container')
    const search = sky.get('input[type="search"]')
    expect(sky.get('.apps-flight-link').attributes('href')).toBe('#cloud-flight')
    expect(directory.get('h2').text()).toBe('官方旗舰产品')

    await sky.get('.apps-intent-chip').trigger('click')
    await flushPromises()
    expect((search.element as HTMLInputElement).value).toBe('待办')
    expect(sky.find('.apps-flight-link').exists()).toBe(false)
    expect(directory.get('[data-testid="apps-search-results"]').text()).toContain('云待办')

    await search.trigger('keydown', { key: 'Escape', isComposing: true })
    expect((search.element as HTMLInputElement).value).toBe('待办')
    await search.trigger('keydown', { key: 'Escape' })
    await flushPromises()
    expect((search.element as HTMLInputElement).value).toBe('')
    expect(sky.findAll('.apps-intent-chip')).toHaveLength(4)
    expect(directory.get('h2').text()).toBe('官方旗舰产品')
    wrapper.unmount()
  })

  it('supports SSO quick filter including yunjian alias and client-only random spotlight', async () => {
    const wrapper = await mountSuspended(AppsHubPage)
    await flushPromises()
    await nextTick()

    await wrapper.get('[data-quick-filter="sso"]').trigger('click')
    await nextTick()

    const cloud = wrapper.get('[data-testid="apps-cloud-section"]')
    expect(cloud.find('a[href="/apps/yunjian"]').exists()).toBe(true)
    expect(cloud.find('a[href="/apps/fc"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="cloud-app-spotlight"]').exists()).toBe(false)

    await wrapper.get('[data-testid="random-cloud-app"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-testid="cloud-app-spotlight"]').exists()).toBe(true)
  })

  it('switches into unified scoped search across flagships and cloud apps', async () => {
    const wrapper = await mountSuspended(AppsHubPage)
    await flushPromises()
    await nextTick()

    await wrapper.get('input[type="search"]').setValue('评论')
    await flushPromises()
    await nextTick()

    expect(wrapper.find('#cloud-flight').exists()).toBe(false)
    expect(wrapper.find('.apps-flight-link').exists()).toBe(false)
    const results = wrapper.get('[data-testid="apps-search-results"]')
    expect(wrapper.find('[data-testid="apps-flagship-section"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="apps-cloud-section"]').exists()).toBe(false)
    expect(results.find('a[href="/apps/yunyan"]').exists()).toBe(true)
    expect(results.get('[data-scope="products"]').text()).toContain('1')
    expect(results.get('[data-scope="apps"]').text()).toContain('0')

    await wrapper.get('input[type="search"]').setValue('AI')
    await flushPromises()
    await nextTick()

    expect(wrapper.get('[data-testid="apps-search-results"] a[href="/apps/ai-sfc"]').exists()).toBe(true)
  })

  it('retries loading after a transient error without hiding failure behind flagship fallbacks', async () => {
    h.getOfficialApps
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(catalog)

    const wrapper = await mountSuspended(AppsHubPage)
    await flushPromises()
    await nextTick()

    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    await wrapper.get('[data-testid="retry-apps"]').trigger('click')
    await flushPromises()
    await nextTick()

    expect(h.getOfficialApps).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('does not resurrect a non-public delisted flagship from static fallback', async () => {
    h.getOfficialApps.mockResolvedValueOnce([
      ...catalog,
      makeApp('yunmerch', '云造', { isPublic: false, publicationStatus: 'delisted' }),
    ])

    const wrapper = await mountSuspended(AppsHubPage)
    await flushPromises()
    await nextTick()

    expect(wrapper.get('[data-testid="apps-flagship-section"]').find('a[href="/apps/yunmerch"]').exists()).toBe(false)
  })

  it('suppresses a missing flagship confirmed removed by the availability probe in both sections and search', async () => {
    h.getRemovedCuratedSlugs.mockResolvedValueOnce(['yunmerch'])

    const wrapper = await mountSuspended(AppsHubPage)
    await flushPromises()
    await nextTick()

    expect(wrapper.get('[data-testid="apps-flagship-section"]').find('a[href="/apps/yunmerch"]').exists()).toBe(false)

    await wrapper.get('input[type="search"]').setValue('merch')
    await flushPromises()
    await nextTick()

    expect(wrapper.get('[data-testid="apps-search-results"]').find('a[href="/apps/yunmerch"]').exists()).toBe(false)
  })

  it('does not let a pending router.replace restore a cleared search query', async () => {
    const wrapper = await mountSuspended(AppsHubPage)
    await flushPromises()
    await nextTick()

    const router = useRouter()
    const origReplace = router.replace.bind(router)
    let resolveFirst!: () => void
    let resolveSecond!: () => void
    const firstDone = new Promise<void>((resolve) => {
      resolveFirst = resolve
    })
    const secondDone = new Promise<void>((resolve) => {
      resolveSecond = resolve
    })
    const spy = vi.spyOn(router, 'replace')
    spy
      .mockImplementationOnce(to => firstDone.then(() => origReplace(to)))
      .mockImplementationOnce(to => secondDone.then(() => origReplace(to)))

    const input = wrapper.get('input[type="search"]')
    await input.setValue('todo')
    await nextTick()
    await input.setValue('')
    await nextTick()

    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy.mock.calls[0]?.[0]).toEqual({ query: { q: 'todo' } })
    expect(spy.mock.calls[1]?.[0]).toEqual({ query: {} })

    // Simulate the earlier navigation committing before the superseding clear completes.
    resolveFirst()
    await flushPromises()
    await nextTick()
    expect((input.element as HTMLInputElement).value).toBe('')

    resolveSecond()
    await flushPromises()
    await nextTick()
    expect((input.element as HTMLInputElement).value).toBe('')
    expect(router.currentRoute.value.query.q).toBeUndefined()

    spy.mockRestore()
    wrapper.unmount()
  })
})
