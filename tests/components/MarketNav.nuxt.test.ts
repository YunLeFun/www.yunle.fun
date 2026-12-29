// @vitest-environment nuxt
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import MarketFeedback from '../../app/components/apps/MarketFeedback.vue'
import MarketNav from '../../app/components/apps/MarketNav.vue'

describe('application navigation and feedback', () => {
  it('uses the same six named destinations and marks the current page', async () => {
    const wrapper = await mountSuspended(MarketNav, { route: '/charts/weekly', global: { stubs: { Icon: true } } })
    try {
      const links = wrapper.findAll('a')
      expect(links.map(link => link.attributes('href'))).toEqual(['/home', '/recent', '/charts/weekly', '/profile/apps', '/workshops', '/reports'])
      expect(wrapper.get('a.is-selected').text()).toBe('本周热门')
      expect(wrapper.get('a.is-selected').attributes('aria-current')).toBe('page')
    }
    finally {
      wrapper.unmount()
    }
  })

  it('announces failures before success messages', async () => {
    const wrapper = await mountSuspended(MarketFeedback, { props: { error: '保存失败', notice: '已保存' }, global: { stubs: { Icon: true } } })
    try {
      expect(wrapper.get('[role="alert"]').text()).toBe('保存失败')
      await wrapper.setProps({ error: '' })
      expect(wrapper.get('[role="status"]').text()).toBe('已保存')
    }
    finally {
      wrapper.unmount()
    }
  })
})
