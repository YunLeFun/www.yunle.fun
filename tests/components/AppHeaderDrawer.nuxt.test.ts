// @vitest-environment nuxt
import type { User } from '../../app/composables/auth/types'
import { mockComponent, mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import { ref } from 'vue'
import AppHeaderDrawer from '../../app/components/AppHeaderDrawer.vue'

const balances = ref({ coin: 128, points: 12500 })
mockNuxtImport('useWalletBalances', () => () => ({
  coin: { loading: ref(false) },
  points: { loading: ref(false) },
  balances,
}))

mockComponent('NotificationBell', {
  template: '<button type="button" data-testid="drawer-notif-bell" />',
})

const sampleItems = [
  { label: '帮助', hint: '指南与常见问题', icon: 'i-lucide-life-buoy', to: '/docs', active: false },
  { label: '会员', hint: '点亮全部晴空', icon: 'i-lucide-crown', to: '/pricing', active: true },
  { label: '博客', hint: '幕后与创作手记', icon: 'i-lucide-pen-line', to: '/blog', active: false },
  { label: '日志', hint: '版本更新足迹', icon: 'i-lucide-history', to: '/changelog', active: false },
]

const globalStubs = {
  Sheet: { props: ['open'], template: '<div v-if="open" data-testid="sheet"><slot /></div>' },
  SheetContent: { template: '<div data-testid="sheet-content"><slot /></div>' },
  SheetHeader: { template: '<div data-testid="sheet-header"><slot /></div>' },
  SheetTitle: { template: '<h2 data-testid="sheet-title"><slot /></h2>' },
  SheetDescription: { template: '<p data-testid="sheet-description"><slot /></p>' },
  AppLogo: { template: '<span>云乐坊</span>' },
  ClientOnly: { template: '<slot />' },
  HeaderAuthArea: {
    props: ['guestPresentation', 'guestLayout'],
    template: '<div data-testid="drawer-auth" :data-presentation="guestPresentation" :data-layout="guestLayout" />',
  },
  HeaderAuthSkeleton: { template: '<div />' },
  LazyNotificationBell: { template: '<button type="button" data-testid="drawer-notif-bell" />' },
  MemberAvatar: { props: ['alt'], template: '<span data-testid="drawer-avatar">{{ alt }}</span>' },
}

describe('appHeaderDrawer', () => {
  beforeEach(() => {
    useState<User | null>('auth_user', () => null).value = null
  })

  it('renders a refined editorial navigation list without cartoon clouds or numbered postcards', async () => {
    const wrapper = await mountSuspended(AppHeaderDrawer, {
      props: { open: true, items: sampleItems },
      global: { stubs: globalStubs },
    })
    await flushPromises()

    expect(wrapper.get('[data-testid="sheet-title"]').text()).toBe('主导航')
    expect(wrapper.get('[data-testid="sheet-description"]').text()).toBe('浏览云乐坊的主要页面和账号入口')
    expect(wrapper.find('a[href="/apps"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/explore"]').exists()).toBe(false)
    expect(wrapper.find('a[href="/download"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/pricing"][aria-current="page"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('01')
    expect(wrapper.text()).not.toContain('你在这里')
    expect(wrapper.find('.ylf-postcard').exists()).toBe(false)

    const auth = wrapper.get('[data-testid="drawer-auth"]')
    expect(auth.attributes('data-presentation')).toBe('labeled')
    expect(auth.attributes('data-layout')).toBe('grid')
  })

  it('renders signed-in account quick links and decluttered footer without duplicate user menu', async () => {
    useState<User | null>('auth_user', () => null).value = {
      id: 'user-1',
      login: 'yunyoujun',
      nickname: '云游君',
    } as User

    const wrapper = await mountSuspended(AppHeaderDrawer, {
      props: { open: true, items: sampleItems },
      global: { stubs: globalStubs },
    })
    await flushPromises()

    expect(wrapper.get('[data-testid="drawer-avatar"]').text()).toBe('云游君')
    expect(wrapper.find('a[href="/profile"]').exists()).toBe(true)
    expect(wrapper.get('a[href="/wallet?asset=ai-points"]').text()).toContain('AI 点数')
    expect(wrapper.get('a[href="/wallet"]').attributes('aria-label')).toContain('128 云币')
    expect(wrapper.get('a[href="/wallet?asset=ai-points"]').attributes('aria-label')).toContain('12.5 点')
    balances.value = { coin: 127, points: 22500 }
    await flushPromises()
    expect(wrapper.get('a[href="/wallet"]').attributes('aria-label')).toContain('127 云币')
    expect(wrapper.get('a[href="/wallet?asset=ai-points"]').attributes('aria-label')).toContain('22.5 点')
    expect(wrapper.find('a[href="/profile/apps"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/settings"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="drawer-notif-bell"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('退出登录')
    expect(wrapper.find('[data-testid="drawer-auth"]').exists()).toBe(false)
  })
})
