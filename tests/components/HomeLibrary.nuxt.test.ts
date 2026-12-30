// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import HomeLibrary from '../../app/components/apps/HomeLibrary.vue'
import AppSelect from '../../app/components/AppSelect.vue'

const h = vi.hoisted(() => ({
  write: vi.fn(),
  app: {
    _id: 'record-id',
    name: '小云状态码',
    marketShortName: 'http',
    slug: 'http',
    ownerLogin: 'YunLeFun',
    websiteUrl: 'https://http.yunle.fun/',
    icon: 'https://http.yunle.fun/cloud.svg',
    isPublic: true,
    publicationStatus: 'published',
  },
}))

mockNuxtImport('useRequireAuth', () => () => {})
mockNuxtImport('onUserSession', () => (load: () => void) => load())
mockNuxtImport('useApps', () => () => ({
  getOfficialApps: async () => [h.app],
  getMyApps: async () => [{ ...h.app, _id: 'private', isPublic: false, name: '我的草稿' }],
  getMyWorkshops: async () => ({ joined: [] }),
}))
mockNuxtImport('useCloudHome', () => () => ({
  read: async () => ({
    configuration: {
      installedApps: [{ appId: 'http' }],
      recentApps: [{ appId: 'http', usedAt: 1234 }, { appId: 'missing', usedAt: 2345 }],
      folders: [{ id: 'tools', name: '工具', appIds: ['http'] }],
      dockApps: [{ appId: 'http' }],
      applicationSources: [],
    },
  }),
  write: h.write,
}))

describe('cloud home library', () => {
  it.each([false, true])('renders legacy rows without changing the synced layout (recent=%s)', async (recent) => {
    const wrapper = await mountSuspended(HomeLibrary, { props: { recent }, global: { stubs: { Icon: true } } })
    try {
      await flushPromises()
      expect(wrapper.get('a[target="_blank"]').attributes('href')).toBe(h.app.websiteUrl)
      expect(wrapper.get('a[target="_blank"]').text()).toBe(h.app.name)
      expect(wrapper.get('section img').attributes('src')).toBe(h.app.icon)
      if (recent) {
        expect(wrapper.text()).toContain('应用暂不可用')
        expect(wrapper.findAll('a[target="_blank"]')).toHaveLength(1)
      }
      else {
        expect(wrapper.getComponent(AppSelect).props('items')).toEqual([{ value: 'private', label: '我的草稿' }])
        expect(wrapper.get('button[title="取消常用"]').attributes('aria-pressed')).toBe('true')
        expect(wrapper.text()).toContain('工具')
      }
      expect(h.write).not.toHaveBeenCalled()
    }
    finally {
      wrapper.unmount()
    }
  })
})
