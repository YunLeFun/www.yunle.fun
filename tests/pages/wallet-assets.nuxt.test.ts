// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { clearNuxtState, useNuxtApp, useState } from '#app'
import WalletPage from '../../app/pages/wallet.vue'

const h = vi.hoisted(() => ({
  navigateTo: vi.fn(),
  rewardHistory: vi.fn(),
  listOrders: vi.fn(),
  listTransactions: vi.fn(),
  refreshCoin: vi.fn(),
  reconcileOrders: vi.fn(),
  toastAdd: vi.fn(),
}))

const authUser = ref<{ id: string } | null>({ id: 'user-1' })

mockNuxtImport('navigateTo', () => h.navigateTo)
mockNuxtImport('useTcbAuth', () => () => ({ user: authUser }))
mockNuxtImport('useAppToast', () => () => ({ add: h.toastAdd }))
mockNuxtImport('useCoin', () => () => ({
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
    useState<boolean>('auth_ready', () => false).value = false
    if (typeof sessionStorage !== 'undefined')
      sessionStorage.clear()
    ;(useNuxtApp() as Record<string, unknown>)._walletInitialLoadInflight = undefined
    authUser.value = { id: 'user-1' }
    h.navigateTo.mockReset()
    h.rewardHistory.mockReset().mockResolvedValue({ items: [], nextSkip: null })
    h.listOrders.mockReset().mockResolvedValue({ items: [], nextSkip: null })
    h.listTransactions.mockReset().mockResolvedValue({ items: [], nextSkip: null })
    h.refreshCoin.mockReset().mockResolvedValue(undefined)
    h.reconcileOrders.mockReset().mockResolvedValue({ reconciled: 0, paid: 0 })
    h.toastAdd.mockReset()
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
    const alert = wrapper.findAll('[role="alert"]').find(item => item.text().includes('奖励历史暂时无法加载'))!
    expect(alert.exists()).toBe(true)
    h.rewardHistory.mockResolvedValue({ items: [], nextSkip: null })
    await alert.get('button').trigger('click')
    await flushPromises()
    expect(h.rewardHistory).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).not.toContain('奖励历史暂时无法加载')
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
    expect(wrapper.text()).toContain('管理 AI 点数，用云币为创作补充能量')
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

  it('loads wallet data without waiting on reconcileOrders and refreshes after a paid reconciliation', async () => {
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
