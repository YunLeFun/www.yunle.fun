import type { AccountSnapshot, CoinTransaction } from '~/types/payment'
import { listCoinTransactions } from '@yunlefun/auth/ledger'
import { isTestAccountFeatureRestriction } from '~/utils/account-feature-restriction'

// 展示工具已收敛到 @yunlefun/types，re-export 保持原引用路径（wallet.vue 等）不变
export { COIN_TX_TYPE_NAMES, formatCoin } from '@yunlefun/types'

/** 订单摘要（account-api listOrders 的脱敏投影），供钱包「订单历史」展示 */
export interface OrderSummary {
  id: string
  orderType: 'membership' | 'recharge_coin' | (string & {})
  appId: string
  /** 金额（分） */
  amount: number
  status: 'pending' | 'paid' | 'failed' | 'refunded' | 'closed' | (string & {})
  payType: string
  /** 会员单 */
  level: string | null
  billingCycle: string | null
  /** 云币充值单 */
  coinAmount: number | null
  packId: string | null
  createdAt: number
  paidAt: number | null
}

export interface RewardHistoryItem {
  grantId: string
  rewardName: string
  coinAmount: number
  membershipDays: number
  status: 'completed' | 'corrected' | 'correction_pending_review'
  creditedAt: number
  correction: null | {
    correctedAt: number
    coin?: { requested: number, recovered: number, shortfall: number, balanceAfter: number }
    membership?: {
      status: 'completed' | 'manual_review_required'
      requestedDays: number
      recoveredDays: number
      expireBefore: number | null
      expireAfter: number | null
    }
  }
}

/** Reward history can be unavailable by account policy without a service failure. */
export interface RewardHistoryPage {
  items: RewardHistoryItem[]
  nextSkip: number | null
  restricted?: boolean
}

/**
 * 平台账户 composable（云币余额 + 会员状态 + 流水）。
 *
 * - 对接 account-api 云函数
 * - 全局共享：通过 useState 在多个组件间复用同一份账户快照
 * - 与登录态联动：用户变化时自动刷新 / 清空
 */
export function useCoin() {
  const nuxtApp = useNuxtApp()
  const callRest = useYunleRest()
  const { user } = useTcbAuth()

  const account = useState<AccountSnapshot | null>('coin_account', () => null)
  const accountOwner = useState<string | null>('coin_account_uid', () => null)
  // 所有入口共享余额。新的强制刷新、登出或扣款会使旧快照失效。
  const revision = useState('coin_account_revision', () => 0)
  const loading = ref(false)
  let localRevision = 0
  const error = ref<string | null>(null)

  const balance = computed(() => account.value?.coin ?? 0)
  const membership = computed(() => account.value?.membership ?? null)
  const isMember = computed(() => !!account.value?.membership.isActive)

  /** 拉取账户全貌（余额 + 会员） */
  async function refresh(options: { throwOnError?: boolean, force?: boolean, userId?: string } = {}): Promise<AccountSnapshot | null> {
    const requestedUserId = options.userId ?? user.value?.id
    if (!requestedUserId || import.meta.server) {
      account.value = null
      accountOwner.value = null
      return null
    }
    const inflight = nuxtApp._coinRefreshInflight as { userId: string, promise: Promise<AccountSnapshot | null> } | undefined
    if (!options.force && !options.throwOnError && inflight?.userId === requestedUserId)
      return inflight.promise

    const version = ++revision.value
    localRevision = version
    const startedWithSession = Boolean(user.value?.id)
    const run = (async () => {
      loading.value = true
      error.value = null
      try {
        const result = await callRest<AccountSnapshot>('/v1/account/me', { method: 'GET', requiresAuth: true })
        if (version !== revision.value || ((startedWithSession || user.value?.id) && user.value?.id !== requestedUserId))
          return null
        account.value = result
        accountOwner.value = requestedUserId
        return account.value
      }
      catch (err) {
        if (version === revision.value)
          error.value = err instanceof Error ? err.message : '获取账户失败'
        console.warn('[useCoin] refresh failed:', err)
        if (options.throwOnError)
          throw err
        return account.value
      }
      finally {
        if (localRevision === version)
          loading.value = false
      }
    })()

    const entry = { userId: requestedUserId, promise: run }
    nuxtApp._coinRefreshInflight = entry
    try {
      return await run
    }
    finally {
      if (nuxtApp._coinRefreshInflight === entry)
        nuxtApp._coinRefreshInflight = undefined
    }
  }

  function applyReceipt(balance: number) {
    if (account.value && accountOwner.value === user.value?.id && Number.isSafeInteger(balance)) {
      revision.value++
      account.value = { ...account.value, coin: balance }
    }
  }

  /**
   * 扣减云币（供各子应用按次消费调用）。
   *
   * @param params 扣费参数
   * @param params.appId 业务应用标识
   * @param params.amount 扣减云币数（正整数）
   * @param params.bizId 业务幂等键（同一 bizId 只扣一次）
   * @param params.meta 业务自定义信息
   */
  async function deduct(params: {
    appId: string
    amount: number
    bizId: string
    meta?: Record<string, unknown>
  }): Promise<{ balance: number, deduped: boolean }> {
    if (import.meta.server)
      throw new Error('账户服务暂不可用')
    const uid = user.value?.id
    const result = await callRest<{ balance: number, deduped: boolean }>(
      '/v1/billing/coins/deductions',
      { method: 'POST', body: params, requiresAuth: true },
    )
    // 同步本地余额
    notifyWalletChange()
    if (uid && user.value?.id === uid && account.value) {
      if (result.deduped) {
        await refresh({ force: true })
      }
      else {
        applyReceipt(result.balance)
      }
    }
    return result
  }

  /**
   * 兜底对账：让服务端把当前用户卡在 pending 的订单逐一向微信核对并补发权益。
   *
   * 用于「支付成功但前端轮询窗口已关闭 / 异步回调漏达」的自愈：进入钱包页时调用一次，
   * 把漏发的云币 / 会员补回来。返回本次确认为已支付的订单数。
   */
  async function reconcileOrders(): Promise<{ reconciled: number, paid: number }> {
    if (!user.value || import.meta.server)
      return { reconciled: 0, paid: 0 }
    try {
      return await callRest<{ reconciled: number, paid: number }>(
        '/v1/payments/wechat/orders/reconcile',
        { method: 'POST', body: {}, requiresAuth: true },
      )
    }
    catch (err) {
      console.warn('[useCoin] reconcile failed:', err)
      return { reconciled: 0, paid: 0 }
    }
  }

  /** 云币流水分页（按时间倒序） */
  async function listTransactions(params: { skip?: number, limit?: number } = {}): Promise<{
    items: CoinTransaction[]
    nextSkip: number | null
  }> {
    if (import.meta.server)
      return { items: [], nextSkip: null }
    const expectedUid = user.value?.id
    if (!expectedUid)
      return { items: [], nextSkip: null }
    const page = await listCoinTransactions(callRest, { ...params, expectedUid })
    if (user.value?.id !== expectedUid)
      throw new Error('账号已切换，请重新加载流水')
    return page
  }

  /** 订单历史分页（会员 / 云币充值订单，按时间倒序） */
  async function listOrders(params: { skip?: number, limit?: number } = {}): Promise<{
    items: OrderSummary[]
    nextSkip: number | null
  }> {
    if (import.meta.server)
      return { items: [], nextSkip: null }
    return callRest<{ items: OrderSummary[], nextSkip: number | null }>(
      '/v1/billing/orders',
      { method: 'GET', query: { skip: params.skip ?? 0, limit: params.limit ?? 10 }, requiresAuth: true },
    )
  }

  /** 运营奖励历史（云币与会员统一来源记录）。 */
  async function listRewardHistory(params: { skip?: number, limit?: number } = {}): Promise<RewardHistoryPage> {
    if (import.meta.server)
      return { items: [], nextSkip: null }
    const raw = await callRest<unknown>(
      '/v1/billing/rewards',
      { method: 'GET', query: { skip: params.skip ?? 0, limit: params.limit ?? 20 }, requiresAuth: true },
    )
    if (isTestAccountFeatureRestriction(raw))
      return { items: [], nextSkip: null, restricted: true }
    const result = raw as RewardHistoryPage
    if (!Array.isArray(result?.items) || (result.nextSkip !== null && !Number.isSafeInteger(result.nextSkip)))
      throw new Error('奖励历史响应无效')
    return result
  }

  // 用户变化时自动刷新（若已由同账号预取填充则跳过重复请求）
  watch(
    () => user.value?.id,
    (newId, oldId) => {
      if (newId !== oldId) {
        if (newId) {
          if (accountOwner.value !== newId) {
            account.value = null
            accountOwner.value = null
            refresh()
          }
        }
        else {
          revision.value++
          nuxtApp._coinRefreshInflight = undefined
          account.value = null
          accountOwner.value = null
        }
      }
    },
    { immediate: false },
  )

  return {
    account: readonly(account),
    balance,
    membership,
    isMember,
    loading: readonly(loading),
    error: readonly(error),
    refresh,
    applyReceipt,
    deduct,
    reconcileOrders,
    listTransactions,
    listOrders,
    listRewardHistory,
  }
}
