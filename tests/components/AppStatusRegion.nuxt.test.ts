// @vitest-environment nuxt
import type { ExplorerCategory } from '../../app/types/app-explorer'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import AppDiscoveryToolbar from '../../app/components/apps/AppDiscoveryToolbar.vue'
import AppReviews from '../../app/components/apps/AppReviews.vue'
import MarketFeedback from '../../app/components/apps/MarketFeedback.vue'
import AppStatusRegion from '../../app/components/AppStatusRegion.vue'
import CloudCollectorBadge from '../../app/components/CloudCollectorBadge.vue'
import FollowListModal from '../../app/components/FollowListModal.vue'
import PrivacyTab from '../../app/components/settings/PrivacyTab.vue'
import SignInCalendar from '../../app/components/SignInCalendar.vue'
import WalletAiPointExchange from '../../app/components/wallet/WalletAiPointExchange.vue'
import WalletPaymentStage from '../../app/components/wallet/WalletPaymentStage.vue'
import DocsPage from '../../app/pages/docs/[...slug].vue'
import DownloadPage from '../../app/pages/download.vue'
import LinkPage from '../../app/pages/link.vue'
import ScanPage from '../../app/pages/scan.vue'

const h = vi.hoisted(() => ({
  state: {} as Record<string, any>,
  docPage: {
    title: '开始使用',
    description: '了解云乐坊',
    toc: { links: [] },
    body: null,
  },
  docIndex: [
    { path: '/docs/getting-started', title: '开始使用', description: '入门说明', searchText: '开始使用 云币 会员' },
    { path: '/docs/contact', title: '联系支持', description: '客服入口', searchText: '联系支持 退款 帮助' },
  ],
}))

mockNuxtImport('usePublicContent', () => () => ({ data: ref(undefined), error: h.state.downloadError }))
mockNuxtImport('useMarket', () => () => h.state.marketApi)
mockNuxtImport('useTcbAuth', () => () => ({ user: ref({ id: 'user-1', nickname: '测试用户' }) }))
mockNuxtImport('useUserProfile', () => () => h.state.profile)
mockNuxtImport('useFollow', () => () => h.state.follow)
mockNuxtImport('useSignIn', () => () => h.state.signIn)
mockNuxtImport('useCoin', () => () => h.state.coin)
mockNuxtImport('useAiPointExchange', () => () => h.state.exchange)
mockNuxtImport('useDeviceAuthorization', () => () => h.state.deviceAuth)
mockNuxtImport('getDocPage', () => () => Promise.resolve(h.docPage))
mockNuxtImport('getDocSearchIndex', () => () => Promise.resolve(h.docIndex))

const categories: ExplorerCategory[] = [
  { id: 'inspiration', label: '灵感智能', description: '智能应用', icon: 'i-lucide-sparkles' },
]

beforeEach(() => {
  h.state.downloadError = ref<Error | null>(null)
  h.state.marketApi = vi.fn().mockResolvedValue({ data: { reviews: [], myReview: null } })
  h.state.profile = {
    getProfile: vi.fn().mockResolvedValue({ hideFollowers: false, hideFollowing: false, notifyOnFollow: true }),
    upsertMyProfile: vi.fn().mockResolvedValue(true),
    syncRestricted: ref(false),
  }
  h.state.follow = {
    listFollowing: vi.fn().mockResolvedValue({ items: [], hidden: false, nextSkip: null }),
    listFollowers: vi.fn().mockResolvedValue({ items: [], hidden: false, nextSkip: null }),
  }
  h.state.signIn = {
    restricted: ref(false),
    status: ref<Record<string, unknown> | null>(null),
    currentStreak: ref(0),
    longestStreak: ref(0),
    weekProgress: ref(0),
    weekLen: ref(7),
    milestoneReward: ref(5),
    history: ref<Array<{ dateKey: string, coins: number, isMember?: boolean, milestone?: boolean }>>([]),
    historyVersion: ref(0),
    historyReady: ref(false),
    historyLoading: ref(false),
    fetchStatus: vi.fn().mockResolvedValue(undefined),
    fetchHistory: vi.fn().mockResolvedValue(undefined),
  }
  h.state.coin = {
    account: ref<{ coin: number } | null>({ coin: 250 }),
    balance: ref(250),
    loading: ref(false),
    error: ref<string | null>(null),
    refresh: vi.fn(),
  }
  h.state.exchange = {
    policy: ref({ enabled: true, pointsPerCoin: 10, minCoin: 1, maxCoin: 10_000 }),
    pending: ref<{ coinAmount: number, pointsPerCoin: number, idempotencyKey: string } | null>(null),
    loading: ref(false),
    submitting: ref(false),
    error: ref(''),
    restricted: ref(false),
    refresh: vi.fn(),
    exchange: vi.fn(),
  }
  h.state.deviceAuth = {
    status: ref<'input' | 'loading' | 'ready' | 'approving' | 'denying' | 'approved' | 'denied' | 'error'>('input'),
    draft: ref(''),
    complete: ref(false),
    invalid: ref(false),
    device: ref<{ userCode: string, clientId: string, displayName: string, deviceName: string, scope: string[] } | null>(null),
    message: ref(''),
    deciding: ref(false),
    describe: vi.fn(),
    decide: vi.fn(),
    reset: vi.fn(),
  }
})

afterEach(() => {
  vi.useRealTimers()
})

describe('appStatusRegion and persistent live regions', () => {
  it('enforces static role and aria-live and stays mounted when empty', async () => {
    const polite = await mountSuspended(AppStatusRegion, {
      props: { politeness: 'polite', atomic: true, message: '' },
    })
    const politeEl = polite.get('[role="status"]').element
    expect(politeEl.getAttribute('aria-live')).toBe('polite')
    expect(politeEl.getAttribute('aria-atomic')).toBe('true')
    expect(politeEl.textContent?.trim()).toBe('')

    await polite.setProps({ politeness: 'assertive', message: '已更新' })
    expect(polite.element).toBe(politeEl)
    expect(politeEl.getAttribute('role')).toBe('status')
    expect(politeEl.getAttribute('aria-live')).toBe('polite')
    expect(politeEl.textContent?.trim()).toBe('已更新')
    polite.unmount()

    const assertive = await mountSuspended(AppStatusRegion, {
      props: { politeness: 'assertive', message: '' },
    })
    const alertEl = assertive.get('[role="alert"]').element
    expect(alertEl.getAttribute('aria-live')).toBe('assertive')
    expect(alertEl.textContent?.trim()).toBe('')
    await assertive.setProps({ message: '发生错误' })
    expect(assertive.element).toBe(alertEl)
    expect(alertEl.textContent?.trim()).toBe('发生错误')
    assertive.unmount()
  })

  it('keeps AppDiscoveryToolbar polite status region mounted when inactive and debounces typing updates', async () => {
    vi.useFakeTimers()
    const wrapper = await mountSuspended(AppDiscoveryToolbar, {
      props: { query: '', selectedCategory: 'all', categories, resultCount: 8 },
    })

    const status = wrapper.get('[role="status"]')
    expect(status.attributes('aria-live')).toBe('polite')
    expect(status.attributes('aria-atomic')).toBe('true')
    expect(status.text().trim()).toBe('')
    expect(wrapper.find('.app-discovery-toolbar__status').exists()).toBe(false)

    // Typing debounces rapid updates
    await wrapper.setProps({ query: 'A', resultCount: 4 })
    expect(status.text().trim()).toBe('')
    await vi.advanceTimersByTimeAsync(200)
    await wrapper.setProps({ query: 'AI', resultCount: 2 })
    expect(status.text().trim()).toBe('')
    await vi.advanceTimersByTimeAsync(350)
    expect(wrapper.get('[role="status"]').element).toBe(status.element)
    expect(status.text().trim()).toBe('找到 2 个应用')

    // Clearing filters empties status without unmounting the region
    await wrapper.setProps({ query: '', selectedCategory: 'all', resultCount: 8 })
    expect(wrapper.get('[role="status"]').element).toBe(status.element)
    expect(status.text().trim()).toBe('')

    // Category click announces immediately
    await wrapper.setProps({ selectedCategory: 'inspiration', resultCount: 3 })
    expect(status.text().trim()).toBe('找到 3 个应用')
    wrapper.unmount()
  })

  it('renders separate persistent alert and status regions in MarketFeedback without mutating roles', async () => {
    const wrapper = await mountSuspended(MarketFeedback, {
      props: { error: '', notice: '' },
      global: { stubs: { Icon: true } },
    })

    const alertEl = wrapper.get('[role="alert"]').element
    const statusEl = wrapper.get('[role="status"]').element
    expect(alertEl.textContent?.trim()).toBe('')
    expect(statusEl.textContent?.trim()).toBe('')

    await wrapper.setProps({ error: '提交失败', notice: '已保存' })
    expect(wrapper.get('[role="alert"]').element).toBe(alertEl)
    expect(wrapper.get('[role="status"]').element).toBe(statusEl)
    expect(alertEl.textContent?.trim()).toBe('提交失败')
    expect(statusEl.textContent?.trim()).toBe('')

    await wrapper.setProps({ error: '' })
    expect(alertEl.textContent?.trim()).toBe('')
    expect(statusEl.textContent?.trim()).toBe('已保存')
    wrapper.unmount()
  })

  it('keeps aria-live="polite" on the same outer DOM node in WalletPaymentStage across phase changes', async () => {
    const wrapper = await mountSuspended(WalletPaymentStage, {
      props: { phase: 'confirm' },
      slots: { default: '<p>确认订单</p>' },
    })

    const liveEl = wrapper.get('[aria-live="polite"]').element
    const firstInner = wrapper.get('.payment-stage').element
    expect(firstInner.getAttribute('data-phase')).toBe('confirm')

    await wrapper.setProps({ phase: 'paying' })
    expect(wrapper.get('[aria-live="polite"]').element).toBe(liveEl)
    expect(wrapper.get('.payment-stage').element).not.toBe(firstInner)
    expect(wrapper.get('.payment-stage').attributes('data-phase')).toBe('paying')

    await wrapper.setProps({ phase: 'success' })
    expect(wrapper.get('[aria-live="polite"]').element).toBe(liveEl)
    expect(wrapper.get('.payment-stage').attributes('data-phase')).toBe('success')
    wrapper.unmount()
  })

  it('keeps polite status region mounted in scan.vue before any QR code is scanned', async () => {
    const wrapper = await mountSuspended(ScanPage)
    const statusRegions = wrapper.findAll('[role="status"]')
    expect(statusRegions.length).toBeGreaterThanOrEqual(2)
    expect(wrapper.find('[aria-live="polite"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('keeps debounced polite status region mounted in docs/[...slug].vue', async () => {
    vi.useFakeTimers()
    const wrapper = await mountSuspended(DocsPage)
    await flushPromises()

    const status = wrapper.get('[role="status"]')
    expect(status.attributes('aria-live')).toBe('polite')
    expect(status.text().trim()).toBe('')

    await wrapper.get('#docs-search').setValue('云币')
    expect(status.text().trim()).toBe('')
    await vi.advanceTimersByTimeAsync(350)
    expect(wrapper.get('[role="status"]').element).toBe(status.element)
    expect(status.text().trim()).toBe('找到 1 条相关帮助内容')

    await wrapper.get('#docs-search').setValue('不存在的词条')
    await vi.advanceTimersByTimeAsync(350)
    expect(status.text().trim()).toBe('没有找到相关帮助内容')
    wrapper.unmount()
  })

  it('keeps a persistent polite status region mounted in PrivacyTab across load and save', async () => {
    const wrapper = await mountSuspended(PrivacyTab)
    const statusEl = wrapper.get('[role="status"]').element
    expect(statusEl.textContent?.trim()).toBe('')

    await flushPromises()
    const switches = wrapper.findAll('button[role="switch"]')
    expect(switches.length).toBeGreaterThan(0)
    await switches[0]!.trigger('click')
    await flushPromises()

    expect(wrapper.get('[role="status"]').element).toBe(statusEl)
    expect(statusEl.textContent?.trim()).toContain('已保存')
    wrapper.unmount()
  })

  it('keeps persistent status and alert regions mounted in WalletAiPointExchange', async () => {
    const wrapper = await mountSuspended(WalletAiPointExchange, {
      props: { availableMicroPoints: 50_000 },
      global: { stubs: { AppModal: { props: ['open'], template: '<div v-if="open" role="dialog"><slot /></div>' } } },
    })

    const initialStatuses = wrapper.findAll('[role="status"]').map(node => node.element)
    const initialAlerts = wrapper.findAll('[role="alert"]').map(node => node.element)
    expect(initialStatuses.length).toBeGreaterThanOrEqual(2)
    expect(initialAlerts.length).toBeGreaterThanOrEqual(3)

    h.state.exchange.error.value = '网络异常，请稍后重试'
    await nextTick()
    expect(wrapper.findAll('[role="alert"]').map(node => node.element)).toEqual(initialAlerts)
    expect(wrapper.findAll('[role="alert"]').some(node => node.text().includes('网络异常'))).toBe(true)

    h.state.exchange.pending.value = { coinAmount: 10, pointsPerCoin: 10, idempotencyKey: 'k1' }
    await nextTick()
    expect(wrapper.findAll('[role="status"]').map(node => node.element)).toEqual(initialStatuses)
    expect(wrapper.findAll('[role="status"]').some(node => node.text().includes('有一笔兑换待确认'))).toBe(true)
    wrapper.unmount()
  })

  it('does not mount a conditional role="status" inside CloudCollectorBadge', async () => {
    const wrapper = await mountSuspended(CloudCollectorBadge, {
      props: { count: 10 },
      global: { stubs: { YlfCuteCloud: true } },
    })
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('已经戳过 10 下云朵')
    wrapper.unmount()
  })

  it('keeps download error status region mounted before and after error changes', async () => {
    const wrapper = await mountSuspended(DownloadPage)
    const statusEl = wrapper.get('[role="status"]').element
    expect(statusEl.textContent?.trim()).toBe('')

    h.state.downloadError.value = new Error('network')
    await nextTick()
    expect(wrapper.get('[role="status"]').element).toBe(statusEl)
    expect(statusEl.textContent?.trim()).toContain('暂时无法获取最新下载信息')
    wrapper.unmount()
  })

  it('keeps AppReviews loading status region mounted after reviews load', async () => {
    let resolveLoad!: (value: { data: { reviews: unknown[], myReview: null } }) => void
    h.state.marketApi.mockReturnValueOnce(new Promise((resolve) => {
      resolveLoad = resolve
    }))
    const wrapper = await mountSuspended(AppReviews, { props: { appKey: 'todo' } })
    const loadingRegion = wrapper.findAll('[role="status"]').find(node => node.text().includes('正在加载评价'))
    expect(loadingRegion).toBeDefined()
    const loadingEl = loadingRegion!.element

    resolveLoad({ data: { reviews: [], myReview: null } })
    await flushPromises()
    expect(wrapper.findAll('[role="status"]').map(node => node.element)).toContain(loadingEl)
    expect(loadingEl.textContent?.trim()).toBe('')
    wrapper.unmount()
  })

  it('keeps SignInCalendar status region mounted when status and history become ready', async () => {
    const wrapper = await mountSuspended(SignInCalendar)
    const statusEl = wrapper.get('[role="status"]').element
    expect(statusEl.textContent?.trim()).not.toBe('')

    h.state.signIn.status.value = { todaySigned: true }
    h.state.signIn.historyReady.value = true
    await nextTick()
    expect(wrapper.get('[role="status"]').element).toBe(statusEl)
    expect(statusEl.textContent?.trim()).toBe('')
    wrapper.unmount()
  })

  it('keeps polite status and assertive alert regions persistently mounted across link.vue states', async () => {
    const wrapper = await mountSuspended(LinkPage)
    const statusEl = wrapper.get('[role="status"]').element
    const alertEl = wrapper.get('[role="alert"]').element
    expect(statusEl.textContent?.trim()).toBe('')
    expect(alertEl.textContent?.trim()).toBe('')

    h.state.deviceAuth.status.value = 'loading'
    await nextTick()
    expect(wrapper.get('[role="status"]').element).toBe(statusEl)
    expect(statusEl.textContent?.trim()).toContain('正在读取授权请求')

    h.state.deviceAuth.device.value = { userCode: 'ABCD-1234', clientId: 'desktop', displayName: '云乐坊桌面端', deviceName: 'Mac', scope: [] }
    h.state.deviceAuth.status.value = 'ready'
    await nextTick()
    expect(statusEl.textContent?.trim()).toContain('云乐坊桌面端')

    h.state.deviceAuth.status.value = 'approving'
    await nextTick()
    expect(statusEl.textContent?.trim()).toContain('正在提交授权')

    h.state.deviceAuth.status.value = 'approved'
    await nextTick()
    expect(statusEl.textContent?.trim()).toContain('授权成功')

    h.state.deviceAuth.status.value = 'denied'
    await nextTick()
    expect(statusEl.textContent?.trim()).toContain('已拒绝授权')

    h.state.deviceAuth.message.value = '授权码已过期'
    h.state.deviceAuth.status.value = 'error'
    await nextTick()
    expect(wrapper.get('[role="alert"]').element).toBe(alertEl)
    expect(alertEl.textContent?.trim()).toContain('授权码已过期')
    wrapper.unmount()
  })

  it('keeps FollowListModal status region mounted with sr-only loading text and empty state', async () => {
    let finishList!: (value: { items: unknown[], hidden: boolean, nextSkip: null }) => void
    h.state.follow.listFollowing.mockReturnValueOnce(new Promise((resolve) => {
      finishList = resolve
    }))

    const wrapper = await mountSuspended(FollowListModal, {
      props: { userId: 'u-1', type: 'following', open: false },
      global: { stubs: { AppModal: { props: ['open'], template: '<div v-if="open" role="dialog"><slot name="content" /></div>' } } },
    })

    await wrapper.setProps({ open: true })
    await nextTick()

    const status = wrapper.get('[role="status"]')
    const statusEl = status.element
    expect(status.attributes('aria-live')).toBe('polite')
    expect(status.text()).toContain('正在加载关注列表')

    finishList({ items: [], hidden: false, nextSkip: null })
    await flushPromises()
    expect(wrapper.get('[role="status"]').element).toBe(statusEl)
    expect(statusEl.textContent?.trim()).toBe('还没有关注')
    wrapper.unmount()
  })
})
