// @vitest-environment nuxt
import type { VueWrapper } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AuthEntryBanner from '../../app/components/auth/AuthEntryBanner.vue'

const wrappers: VueWrapper[] = []
// Keep real routing and source verification without loading the login form.
vi.mock('~/pages/login.vue', () => ({ default: { render: () => null } }))

async function mount(redirect: string) {
  const wrapper = await mountSuspended(AuthEntryBanner, {
    route: `/login?${new URLSearchParams({ redirect })}`,
    global: {
      stubs: {
        Icon: true,
      },
    },
  })
  wrappers.push(wrapper)
  return wrapper
}

afterEach(() => {
  for (const wrapper of wrappers.splice(0))
    wrapper.unmount()
})

describe('auth entry destination', () => {
  it('preserves the complete device code and its character-by-character accessible label', async () => {
    const code = 'ABCD-EFGH'
    const wrapper = await mount(`/link?${new URLSearchParams({ code })}`)

    expect(wrapper.get('code').text()).toBe(code)
    expect(wrapper.get('code').attributes('aria-label')).toBe(`设备码 ${code.split('').join(' ')}`)
    expect(wrapper.text()).toContain('请核对桌面应用上的设备码')
  })

  it('shows the destination label for protected site pages', async () => {
    const wrapper = await mount('/wallet?tab=coins')

    expect(wrapper.text()).toContain('登录后前往钱包')
  })
})
