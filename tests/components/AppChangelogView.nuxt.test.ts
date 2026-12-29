// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shallowRef } from 'vue'
import AppChangelogView from '../../app/components/apps/AppChangelogView.vue'

const h = vi.hoisted(() => ({
  route: { params: { slug: 'yunyan' } },
  useChangelog: vi.fn(),
}))

mockNuxtImport('useRoute', () => () => h.route)
mockNuxtImport('useApps', () => () => ({ getAppBySlug: async () => null }))
vi.mock('../../app/composables/useAppChangelog', () => ({ useAppChangelog: h.useChangelog }))

describe('app changelog page', () => {
  beforeEach(() => {
    h.useChangelog.mockReset()
  })

  it.each(['yunyan', 'life'])('renders a usable page for %s without requesting an unconfigured feed', async (slug) => {
    h.route.params.slug = slug
    const wrapper = await mountSuspended(AppChangelogView)
    expect(h.useChangelog).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('暂无公开更新日志')
    expect(wrapper.text()).not.toContain('暂时无法同步')
    expect(wrapper.find('a[href*="github.com"]').exists()).toBe(false)
    expect(wrapper.find('button[aria-expanded]').exists()).toBe(false)
    expect(wrapper.find(`a[href="/apps/${slug}"]`).exists()).toBe(true)
    expect(wrapper.find(`a[href="/apps/${slug}#downloads"]`).exists()).toBe(slug === 'life')
  })

  it('distinguishes a pending sync, an empty feed, and a failed sync', async () => {
    h.route.params.slug = 'saier'
    const data = shallowRef({ entries: [], pending: true, degraded: false })
    h.useChangelog.mockReturnValue({ data, error: shallowRef() })
    const wrapper = await mountSuspended(AppChangelogView)
    expect(wrapper.text()).toContain('正在同步更新日志')
    data.value = { entries: [], pending: false, degraded: false }
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('暂无公开更新日志')
    expect(wrapper.text()).not.toContain('筛选')
    data.value = { entries: [], pending: false, degraded: true }
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('暂时无法同步更新日志')
    expect(wrapper.find('a[href="https://github.com/YunYouJun/saier/releases"]').exists()).toBe(true)
  })
})
