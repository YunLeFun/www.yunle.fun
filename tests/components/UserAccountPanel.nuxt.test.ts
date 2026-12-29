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

  it.each(['', '13800001234', undefined])('shows the shared neutral label for an unavailable nickname (%s)', async (nickname) => {
    const wrapper = await mountSuspended(UserAccountPanel, {
      props: { user: { ...user, nickname } },
      global: { stubs: globalStubs },
    })
    const identity = wrapper.get('[data-testid="account-profile-link"]')
    expect(identity.text()).toContain('云乐坊账号')
    expect(identity.text()).not.toContain(user.login)
    expect(identity.text()).not.toContain('13800001234')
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

    const identity = wrapper.get('[data-testid="account-profile-link"]')
    expect(identity.attributes('href')).toBe('/profile')
    expect(identity.get('.member-badge').text()).toBe('会员')
    const corner = identity.get('.member-avatar .member-cloud')
    const badge = identity.get('.member-badge .member-cloud')
    expect(corner.find('.member-cloud__spark').exists()).toBe(true)
    expect(badge.findAll('path')).toHaveLength(1)
    expect(badge.get('.member-cloud__star').attributes('d')).toBe(corner.get('.member-cloud__star').attributes('d'))
    expect([corner, badge].every(mark => mark.attributes('aria-hidden') === 'true')).toBe(true)
    expect(badge.get('defs [id]').attributes('id')).not.toBe(corner.get('defs [id]').attributes('id'))
    expect(identity.findAll('[aria-label="云乐坊会员"]')).toHaveLength(1)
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

  it('shares the touch state across both member marks and releases it on pointer up or scroll', async () => {
    const wrapper = await mountSuspended(UserAccountPanel, {
      props: { user, isMember: true, variant: 'drawer' },
      global: { stubs: globalStubs },
    })
    const identity = wrapper.get('[data-testid="account-profile-link"]')
    const pressed = () => identity.attributes('data-member-pressed')
    await identity.trigger('pointerdown', { pointerType: 'mouse' })
    expect(pressed()).toBeUndefined()
    for (const event of ['pointerup', 'pointercancel']) {
      await identity.trigger('pointerdown', { pointerType: 'touch' })
      expect(pressed()).toBe('true')
      await identity.trigger(event)
      expect(pressed()).toBeUndefined()
    }
    expect(wrapper.emitted('close')).toBeUndefined()
    wrapper.unmount()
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
    expect(wrapper.find('.member-cloud').exists()).toBe(false)
    expect(wrapper.find('.member-badge').exists()).toBe(false)
    expect(wrapper.get('[data-slot="avatar-fallback"]').attributes('aria-label')).toBe(user.nickname)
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
