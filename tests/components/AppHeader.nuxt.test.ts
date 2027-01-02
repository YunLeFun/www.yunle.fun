// @vitest-environment nuxt
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import AppHeader from '../../app/components/AppHeader.vue'

const globalStubs = {
  UHeader: {
    props: ['menu'],
    template: `
      <header>
        <span data-testid="menu-title">{{ menu?.title }}</span>
        <span data-testid="menu-description">{{ menu?.description }}</span>
        <slot name="left" />
        <slot />
        <slot name="right" />
        <slot name="body" />
      </header>
    `,
  },
  UColorModeButton: { template: '<button type="button" />' },
  ClientOnly: { template: '<slot />' },
  HeaderAuthArea: { template: '<div />' },
  HeaderAuthSkeleton: { template: '<div />' },
  YlfSiteMenu: { template: '<button type="button" />' },
  AppLogo: { template: '<span>云乐坊</span>' },
  USeparator: { template: '<hr>' },
}

describe('app header', () => {
  it('provides translated accessible text for the mobile menu dialog', async () => {
    const wrapper = await mountSuspended(AppHeader, {
      global: { stubs: globalStubs },
    })

    expect(wrapper.get('[data-testid="menu-title"]').text()).toBe('主导航')
    expect(wrapper.get('[data-testid="menu-description"]').text()).toBe('浏览云乐坊的主要页面和账号入口')
    expect(wrapper.findAll('a[href="/apps"]')[0]?.text()).toBe('应用')
    expect(wrapper.findAll('a[href="/changelog"]')[0]?.text()).toBe('日志')
    expect(wrapper.findAll('a[href="/docs"]')[0]?.text()).toBe('帮助')
    expect(wrapper.find('a[href="/products"]').exists()).toBe(false)
    expect(wrapper.find('a[href="/explore"]').exists()).toBe(false)
    expect(wrapper.find('a[href="/developer"]').exists()).toBe(false)
  })

  it('keeps a stable minimum while allowing authenticated controls to expand', async () => {
    const wrapper = await mountSuspended(AppHeader, {
      global: { stubs: globalStubs },
    })

    const authSlot = wrapper.get('[data-testid="header-auth-slot"]')

    expect(authSlot.classes()).toContain('min-w-24')
    expect(authSlot.classes()).toContain('lg:min-w-48')
    expect(authSlot.classes()).toContain('shrink-0')
    expect(authSlot.classes().some(className => /(?:^|:)w-/.test(className))).toBe(false)
  })

  it('exposes the desktop links and the current section in a native navigation landmark', async () => {
    const wrapper = await mountSuspended(AppHeader, {
      route: '/blog',
      global: { stubs: globalStubs },
    })

    const nav = wrapper.get('nav[aria-label="主导航"]')
    expect(nav.findAll('ul > li > a')).toHaveLength(5)
    expect(nav.get('a[aria-current="page"]').attributes('href')).toBe('/blog')
  })

  it('applies the sky surface attribute when transparentTop is enabled at top', async () => {
    const wrapper = await mountSuspended(AppHeader, {
      props: { transparentTop: true },
      global: { stubs: globalStubs },
    })

    expect(wrapper.get('header').attributes('data-surface')).toBe('sky')
    expect(wrapper.get('[data-testid="header-auth-slot"]').classes()).toContain('shrink-0')
    expect(wrapper.find('[data-testid="motion-toggle"]').exists()).toBe(true)
  })
})
