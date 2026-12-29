// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it } from 'vitest'
import { ref } from 'vue'
import UserAccountPanel from '../../app/components/UserAccountPanel.vue'

const balances = ref<{ coin: number | null, points: number | null }>({ coin: null, points: null })
const loading = ref(false)
mockNuxtImport('useWalletBalances', () => () => ({
  coin: { loading },
  points: { loading },
  balances,
}))

const user = {
  id: 'user-1',
  login: 'skywalker',
  email: 'sky@example.com',
  phone: null,
  nickname: '晴空旅人',
  avatar: null,
}

const globalStubs = {
  MemberAvatar: {
    props: ['alt'],
    template: '<span data-testid="member-avatar">{{ alt }}</span>',
  },
  MemberBadge: {
    template: '<span data-testid="member-badge">会员</span>',
  },
  UIcon: {
    template: '<span aria-hidden="true" />',
  },
  AppCountUp: {
    props: ['value', 'format'],
    template: '<span>{{ format ? format(value) : value }}</span>',
  },
  AppSkeleton: {
    template: '<span />',
  },
  NuxtLink: {
    props: ['to'],
    template: '<a :href="to"><slot /></a>',
  },
}

describe('userAccountPanel', () => {
  beforeEach(() => {
    balances.value = { coin: null, points: null }
    loading.value = false
  })

  it('organizes identity, high-value shortcuts, utilities, and logout into separate levels', async () => {
    balances.value = { coin: 128, points: 12500 }
    const wrapper = await mountSuspended(UserAccountPanel, {
      props: {
        user,
        isMember: true,
      },
      global: { stubs: globalStubs },
    })

    expect(wrapper.get('[data-testid="account-profile-link"]').attributes('href')).toBe('/profile')
    expect(wrapper.get('[data-testid="member-badge"]').text()).toBe('会员')
    expect(wrapper.get('[data-testid="account-wallet-link"]').attributes('href')).toBe('/wallet')
    expect(wrapper.get('[data-testid="account-wallet-link"]').attributes('aria-label')).toBe('我的云币，128 云币')
    expect(wrapper.get('[data-testid="account-coin-balance"]').text()).toBe('128')
    expect(wrapper.get('[data-testid="account-points-balance"]').text()).toBe('12.5')
    expect(wrapper.get('[data-testid="account-wallet-link"]').text()).not.toContain('我的云币')
    expect(wrapper.get('[data-testid="account-points-link"]').attributes('href')).toBe('/wallet?asset=ai-points')
    expect(wrapper.get('[data-testid="account-apps-link"]').attributes('href')).toBe('/profile/apps')
    expect(wrapper.get('[data-testid="account-settings-link"]').attributes('href')).toBe('/settings')
    expect(wrapper.text()).not.toContain('复制 UID')
    expect(wrapper.get('[data-testid="account-logout"]').text()).toContain('退出登录')
  })

  it('shows a restrained regular-user status and a balance skeleton without hiding navigation', async () => {
    loading.value = true
    const wrapper = await mountSuspended(UserAccountPanel, {
      props: {
        user,
      },
      global: { stubs: globalStubs },
    })

    expect(wrapper.text()).toContain('普通用户')
    expect(wrapper.find('[data-testid="member-badge"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="account-coin-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="account-apps-link"]').exists()).toBe(true)
  })

  it('emits close for navigation and a dedicated logout event', async () => {
    const wrapper = await mountSuspended(UserAccountPanel, {
      props: { user },
      global: { stubs: globalStubs },
    })

    expect(wrapper.find('[data-testid="account-coin-balance"]').exists()).toBe(false)
    await wrapper.get('[data-testid="account-points-link"]').trigger('click')
    await wrapper.get('[data-testid="account-profile-link"]').trigger('click')
    await wrapper.get('[data-testid="account-logout"]').trigger('click')

    expect(wrapper.emitted('close')).toHaveLength(2)
    expect(wrapper.emitted('logout')).toHaveLength(1)
  })
})
