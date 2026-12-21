// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { ref } from 'vue'
import AppTipButton from '../../app/components/AppTipButton.vue'

const h = vi.hoisted(() => ({ add: vi.fn(), tip: vi.fn() }))
mockNuxtImport('useAppToast', () => () => ({ add: h.add }))
mockNuxtImport('useTcbAuth', () => () => ({ user: ref({ id: 'reader' }) }))
mockNuxtImport('useAppTips', () => () => ({
  getAppSupport: async () => null,
  tip: h.tip,
}))

it.each([
  ['云币余额不足', '/wallet#coin-recharge'],
  ['今日投币已达上限', undefined],
  ['offline', '/wallet?view=history'],
])('routes tip feedback for %s without retrying a charge', async (message, href) => {
  h.add.mockClear()
  h.tip.mockReset().mockRejectedValueOnce(new Error(message))
  const wrapper = await mountSuspended(AppTipButton, {
    props: { app: { _id: 'demo', slug: 'demo', name: '示例' } },
  })
  await wrapper.get('button').trigger('click')
  await flushPromises()
  expect(h.tip).toHaveBeenCalledTimes(1)
  expect(h.add).toHaveBeenCalledOnce()
  expect(h.add.mock.calls[0]![0].action?.href).toBe(href)
  expect(h.add.mock.calls[0]![0].description).not.toContain('offline')
  wrapper.unmount()
})
