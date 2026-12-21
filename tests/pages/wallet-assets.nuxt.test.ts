// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { clearNuxtState, useNuxtApp, useState } from '#app'
import { prefetchWalletOnSession } from '../../app/composables/useWalletData'
import WalletPage from '../../app/pages/wallet.vue'

const h = vi.hoisted(() => ({
  navigateTo: vi.fn(),
  rewardHistory: vi.fn(),
  listOrders: vi.fn(),
  listTransactions: vi.fn(),
  refreshCoin: vi.fn(),
  reconcileOrders: vi.fn(),
  toastAdd: vi.fn(),
  signInStatus: vi.fn(),
  signInHistory: vi.fn(),
}))

const authUser = ref<{ id: string } | null>({ id: 'user-1' })
const coinAccount = ref<{ coin: number } | null>(null)

mockNuxtImport('navigateTo', () => h.navigateTo)
mockNuxtImport('useTcbAuth', () => () => ({ user: authUser }))
vi.mock('~/composables/auth/useAuthSession', () => ({
  useTcbAuthSession: () => ({
    user: authUser,
    loading: ref(false),
    error: ref(null),
    isAuthenticated: computed(() => Boolean(authUser.value)),
    authReady: computed(() => useState<boolean>('auth_ready', () => false).value),
    authStatus: computed(() => !useState<boolean>('auth_ready', () => false).value ? 'pending' : authUser.value ? 'authenticated' : 'guest'),
    checkAuthStatus: vi.fn(async () => {}),
    logout: vi.fn(async () => {}),
  }),
}))
mockNuxtImport('useAccountAccess', () => () => ({
  access: ref({ state: 'active', restricted: false }),
  loading: ref(false),
  refresh: vi.fn(async () => ({ state: 'active', restricted: false })),
  recoverAccount: vi.fn(),
  clear: vi.fn(),
}))
mockNuxtImport('useYunleAuthClient', () => () => ({
  getSession: vi.fn(async () => ({
    data: authUser.value ? { session: { access_token: 'tok', refresh_token: '', expires_at: Date.now() + 60_000, user: { id: authUser.value.id } } } : { session: null },
    error: null,
  })),
}))
mockNuxtImport('useSignIn', () => () => ({
  status: ref(null),
  signedToday: ref(false),
  reward: ref(1),
  currentStreak: ref(0),
  longestStreak: ref(0),
  weekProgress: ref(0),
  weekLen: ref(7),
  milestoneReward: ref(10),
  history: ref([]),
  historyVersion: ref(0),
  historyLoading: ref(false),
  historyReady: ref(false),
  loading: ref(false),
  submitting: ref(false),
  restricted: ref(false),
  fetchStatus: h.signInStatus,
  fetchHistory: h.signInHistory,
  signIn: vi.fn(),
  autoClaim: vi.fn(),
}))
mockNuxtImport('useAppToast', () => () => ({ add: h.toastAdd }))
mockNuxtImport('useCoin', () => () => ({
  account: coinAccount,
  balance: ref(0),
  membership: ref(null),
  isMember: ref(false),
  reconcileOrders: h.reconcileOrders,
  refresh: h.refreshCoin,
  listTransactions: h.listTransactions,
  listRewardHistory: h.rewardHistory,
  listOrders: h.listOrders,
}))
mockNuxtImport('useCoinRecharge', () => () => ({
  resumePending: vi.fn(() => false),
  phase: ref('idle'),
  selectedCoin: ref(0),
  selectedPrice: ref(0),
  loading: ref(false),
  errorMessage: ref(''),
  currentOrder: ref(null),
  selectPack: vi.fn(),
  selectCustom: vi.fn(),
  createOrder: vi.fn(),
  reset: vi.fn(),
}))

describe('wallet asset navigation', () => {
  beforeEach(() => {
    clearNuxtState()
    useState<unknown[]>('wallet_transactions', () => []).value = []
    useState<unknown[]>('wallet_orders', () => []).value = []
    useState<unknown[]>('wallet_rewards', () => []).value = []
    useState<unknown[]>('signin_history', () => []).value = []
    useState<number>('signin_history_version', () => 0).value = 0
    useState<string | null>('wallet_owner_uid', () => null).value = null
    useState<string | null>('wallet_prev_auth_uid', () => null).value = null
    useState<string | null>('wallet_loaded_uid', () => null).value = null
    useState<number>('wallet_loaded_at', () => 0).value = 0
    useState<number | null>('wallet_loaded_balance', () => null).value = null
    useState<boolean>('wallet_order_load_failed', () => false).value = false
    useState<string | null>('wallet_reconcile_checked_uid', () => null).value = null
    useState<number>('wallet_reconcile_checked_at', () => 0).value = 0
    coinAccount.value = null
    useState<boolean>('auth_ready', () => false).value = false
    if (typeof sessionStorage !== 'undefined')
      sessionStorage.clear()
    ;(useNuxtApp() as Record<string, unknown>)._walletInitialLoadInflight = undefined
    ;(useNuxtApp() as Record<string, unknown>)._walletReconcileInflight = undefined
    authUser.value = { id: 'user-1' }
    h.navigateTo.mockReset()
    h.rewardHistory.mockReset().mockResolvedValue({ items: [], nextSkip: null })
    h.listOrders.mockReset().mockResolvedValue({ items: [], nextSkip: null })
    h.listTransactions.mockReset().mockResolvedValue({ items: [], nextSkip: null })
    h.refreshCoin.mockReset().mockResolvedValue(undefined)
    h.reconcileOrders.mockReset().mockResolvedValue({ reconciled: 0, paid: 0 })
    h.toastAdd.mockReset()
    h.signInStatus.mockReset().mockResolvedValue(null)
    h.signInHistory.mockReset().mockResolvedValue([])
  })

  it('labels Play orders by channel and displays WeChat order amounts in yuan', async () => {
    const order = {
      orderType: 'membership',
      appId: 'cook',
      billingCycle: 'month',
      status: 'paid',
      createdAt: Date.UTC(2026, 10, 25),
    }
    h.listOrders.mockResolvedValue({
      items: [
        { ...order, id: 'play', payType: 'google_play', amount: 0 },
        { ...order, id: 'wechat', payType: 'native', amount: 1200 },
      ],
      nextSkip: null,
    })
    const wrapper = await mountSuspended(WalletPage, { route: '/wallet' })
    await flushPromises()
    expect(wrapper.text()).toContain('Google Play')
    expect(wrapper.text()).toContain('¥12.00')
    wrapper.unmount()
  })

  it('shows an account limitation without a service alert or retry control', async () => {
    h.rewardHistory.mockResolvedValue({ items: [], nextSkip: null, restricted: true })
    const wrapper = await mountSuspended(WalletPage, { route: '/wallet' })
    await flushPromises()
    const notice = wrapper.get('[data-testid="test-account-reward-history"]')
    expect(notice.attributes('role')).toBe('status')
    expect(notice.text()).toContain('测试账号暂不支持奖励历史')
    expect(notice.text()).toContain('仍可查看云币余额和明细')
    expect(notice.find('button').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('奖励历史暂时无法加载')
    wrapper.unmount()
  })

  it('keeps an actual reward-service failure retryable without misclassifying the account', async () => {
    h.rewardHistory.mockRejectedValueOnce(new Error('network failed'))
    const wrapper = await mountSuspended(WalletPage, { route: '/wallet' })
    await flushPromises()
    expect(wrapper.find('[data-testid="test-account-reward-history"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('签到状态暂时无法同步')
    expect(wrapper.text()).not.toContain('今日待领取')
    expect(wrapper.find('.sign-in-heatmap__cell').exists()).toBe(false)
    const alert = wrapper.findAll('[role="alert"]').find(item => item.text().includes('奖励历史暂时无法加载'))!
    expect(alert.exists()).toBe(true)
    h.rewardHistory.mockResolvedValue({ items: [], nextSkip: null })
    await alert.get('button').trigger('click')
    await flushPromises()
    expect(h.rewardHistory).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).not.toContain('奖励历史暂时无法加载')
    wrapper.unmount()
  })

  it('opens read-only history without checkout or reconciliation', async () => {
    const wrapper = await mountSuspended(WalletPage, { route: '/wallet?view=history' })
    await flushPromises()
    expect(wrapper.text()).toContain('云币明细')
    expect(wrapper.text()).not.toContain('云币充值')
    expect(wrapper.text()).not.toContain('订单历史')
    expect(h.reconcileOrders).not.toHaveBeenCalled()
    expect(h.listTransactions).toHaveBeenCalled()
    wrapper.unmount()
  })

  it('deep-links to AI points and preserves a compact route-backed asset switch', async () => {
    const wrapper = await mountSuspended(WalletPage, {
      route: '/wallet?asset=ai-points',
      global: {
        stubs: {
          WalletAiPointsPanel: { template: '<section data-testid="ai-points-panel">AI 资产面板</section>' },
          LazyWalletAiPointsPanel: { template: '<section data-testid="ai-points-panel">AI 资产面板</section>' },
        },
      },
    })
    await flushPromises()

    expect(wrapper.get('[data-testid="ai-points-panel"]').text()).toContain('AI 资产面板')
    expect(wrapper.text()).toContain('管理与兑换 AI 点数')
    expect(wrapper.text()).not.toContain('云币充值')

    await wrapper.get('[data-testid="wallet-asset-coin"]').trigger('click')
    await flushPromises()
    expect(h.navigateTo).toHaveBeenCalledWith({ path: '/wallet', query: {} }, { replace: true })
    wrapper.unmount()
  })

  it('gives the custom coin input stable id, name, and label associations', async () => {
    const wrapper = await mountSuspended(WalletPage, { route: '/wallet' })
    await flushPromises()

    const input = wrapper.get('#wallet-custom-coin')
    expect(input.attributes('name')).toBe('customCoin')
    expect(wrapper.get('label[for="wallet-custom-coin"]').text()).toContain('自定义充值额度')
    wrapper.unmount()
  })

  it('loads wallet data without waiting on reconcileOrders when a pending order exists and refreshes after a paid reconciliation', async () => {
    h.listOrders.mockResolvedValue({
      items: [{
        id: 'pending-1',
        orderType: 'recharge_coin',
        appId: 'yunle',
        amount: 1000,
        status: 'pending',
        payType: 'native',
        level: null,
        billingCycle: null,
        coinAmount: 100,
        packId: 'starter',
        createdAt: Date.UTC(2026, 10, 25),
        paidAt: null,
      }],
      nextSkip: null,
    })
    let finishReconcile!: (value: { reconciled: number, paid: number }) => void
    h.reconcileOrders.mockImplementationOnce(() => new Promise((resolve) => {
      finishReconcile = resolve
    }))

    const wrapper = await mountSuspended(WalletPage, { route: '/wallet' })
    await flushPromises()

    expect(h.reconcileOrders).toHaveBeenCalledTimes(1)
    expect(h.refreshCoin).toHaveBeenCalledTimes(1)
    expect(h.listTransactions).toHaveBeenCalledTimes(1)
    expect(h.listOrders).toHaveBeenCalledTimes(1)
    expect(h.rewardHistory).toHaveBeenCalledTimes(1)

    finishReconcile({ reconciled: 1, paid: 1 })
    await flushPromises()

    expect(h.toastAdd).toHaveBeenCalledWith(expect.objectContaining({ title: '已为你补发到账', color: 'success' }))
    expect(h.refreshCoin).toHaveBeenCalledTimes(2)
    expect(h.refreshCoin).toHaveBeenLastCalledWith({ force: true })
    expect(h.listTransactions).toHaveBeenCalledTimes(2)
    expect(h.listOrders).toHaveBeenCalledTimes(2)
    expect(h.rewardHistory).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('skips reconcileOrders when there are no pending orders or pending checkout storage keys', async () => {
    const wrapper = await mountSuspended(WalletPage, { route: '/wallet' })
    await flushPromises()

    expect(h.listOrders).toHaveBeenCalledTimes(1)
    expect(h.reconcileOrders).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('retries reconcileOrders when a checkout marker appears after an earlier empty wallet visit', async () => {
    const firstVisit = await mountSuspended(WalletPage, { route: '/wallet' })
    await flushPromises()
    expect(h.reconcileOrders).not.toHaveBeenCalled()
    firstVisit.unmount()

    sessionStorage.setItem('wxpay:pending-recharge', '{"outTradeNo":"trade-2"}')
    const secondVisit = await mountSuspended(WalletPage, { route: '/wallet' })
    await flushPromises()
    expect(h.reconcileOrders).toHaveBeenCalledTimes(1)
    secondVisit.unmount()
  })

  it('runs reconcileOrders when orders are paginated beyond the first page', async () => {
    h.listOrders.mockResolvedValue({
      items: [{
        id: 'paid-1',
        orderType: 'recharge_coin',
        appId: 'yunle',
        amount: 1000,
        status: 'paid',
        payType: 'native',
        level: null,
        billingCycle: null,
        coinAmount: 100,
        packId: 'starter',
        createdAt: Date.UTC(2026, 10, 25),
        paidAt: Date.UTC(2026, 10, 25),
      }],
      nextSkip: 10,
    })

    const wrapper = await mountSuspended(WalletPage, { route: '/wallet' })
    await flushPromises()

    expect(h.reconcileOrders).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('distinguishes failed requests from empty records and allows independent retries', async () => {
    h.listOrders.mockRejectedValueOnce(new Error('offline'))
    h.listTransactions.mockRejectedValueOnce(new Error('offline'))
    const wrapper = await mountSuspended(WalletPage, { route: '/wallet' })
    await flushPromises()
    expect(wrapper.text()).toContain('云币明细暂时无法加载')
    expect(wrapper.text()).toContain('订单暂时无法加载')
    expect(wrapper.text()).not.toContain('暂无订单')
    expect(wrapper.text()).not.toContain('暂无云币记录')
    for (const button of wrapper.findAll('button').filter(button => button.text() === '刷新'))
      await button.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('暂无订单')
    expect(wrapper.text()).toContain('暂无云币记录')
    wrapper.unmount()
  })

  it('keeps reconcileOrders enabled when listOrders fails', async () => {
    h.listOrders.mockRejectedValueOnce(new Error('orders offline'))

    const wrapper = await mountSuspended(WalletPage, { route: '/wallet' })
    await flushPromises()

    expect(h.reconcileOrders).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('refreshes wallet ledger within 30s TTL when account coin balance changes externally', async () => {
    coinAccount.value = { coin: 100 }
    const firstVisit = await mountSuspended(WalletPage, { route: '/wallet' })
    await flushPromises()
    expect(h.listTransactions).toHaveBeenCalledTimes(1)
    firstVisit.unmount()

    coinAccount.value = { coin: 99 }
    const secondVisit = await mountSuspended(WalletPage, { route: '/wallet' })
    await flushPromises()
    expect(h.listTransactions).toHaveBeenCalledTimes(2)
    secondVisit.unmount()
  })

  it('skips duplicate wallet requests when WalletPage mounts right after prefetchWalletOnSession', async () => {
    await prefetchWalletOnSession('coin')
    expect(h.refreshCoin).toHaveBeenCalledTimes(1)
    expect(h.listTransactions).toHaveBeenCalledTimes(1)
    expect(h.listOrders).toHaveBeenCalledTimes(1)
    expect(h.rewardHistory).toHaveBeenCalledTimes(1)
    expect(h.reconcileOrders).not.toHaveBeenCalled()

    const wrapper = await mountSuspended(WalletPage, { route: '/wallet' })
    await flushPromises()

    expect(h.refreshCoin).toHaveBeenCalledTimes(1)
    expect(h.listTransactions).toHaveBeenCalledTimes(1)
    expect(h.listOrders).toHaveBeenCalledTimes(1)
    expect(h.rewardHistory).toHaveBeenCalledTimes(1)
    expect(h.reconcileOrders).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('does not fetch coin wallet or sign-in data when deep-linking to ?asset=ai-points', async () => {
    await prefetchWalletOnSession('ai-points')
    const wrapper = await mountSuspended(WalletPage, {
      route: '/wallet?asset=ai-points',
      global: {
        stubs: {
          WalletAiPointsPanel: { template: '<section data-testid="ai-points-panel">AI 资产面板</section>' },
          LazyWalletAiPointsPanel: { template: '<section data-testid="ai-points-panel">AI 资产面板</section>' },
        },
      },
    })
    await flushPromises()

    expect(h.refreshCoin).not.toHaveBeenCalled()
    expect(h.listTransactions).not.toHaveBeenCalled()
    expect(h.listOrders).not.toHaveBeenCalled()
    expect(h.rewardHistory).not.toHaveBeenCalled()
    expect(h.reconcileOrders).not.toHaveBeenCalled()
    expect(h.signInStatus).not.toHaveBeenCalled()
    expect(h.signInHistory).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('shows the wallet skeleton while auth is pending and loads wallet data once user arrives', async () => {
    authUser.value = null
    useState<boolean>('auth_ready').value = false

    const wrapper = await mountSuspended(WalletPage, { route: '/wallet' })
    await flushPromises()

    expect(wrapper.find('[data-testid="wallet-auth-skeleton"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('去登录')
    expect(h.refreshCoin).not.toHaveBeenCalled()

    authUser.value = { id: 'user-1' }
    await flushPromises()

    expect(wrapper.find('[data-testid="wallet-auth-skeleton"]').exists()).toBe(false)
    expect(h.refreshCoin).toHaveBeenCalledTimes(1)
    expect(h.listTransactions).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })
})
