import type { AccountSnapshot, CoinTransaction } from '~/types/payment'
import {
  readWalletSnapshot,
  writeWalletSnapshot,
} from '~/utils/wallet-cache'

interface WalletInitialLoadInflight {
  userId: string
  promise: Promise<void>
  callbacks: Array<(paid: number) => void>
}

const WALLET_FRESH_TTL_MS = 30_000
const PENDING_CHECKOUT_KEYS = ['wxpay:pending-recharge', 'wxpay:pending-order'] as const

function hasPendingCheckoutInStorage(): boolean {
  if (typeof sessionStorage === 'undefined')
    return false
  try {
    return PENDING_CHECKOUT_KEYS.some(key => Boolean(sessionStorage.getItem(key)))
  }
  catch {
    return false
  }
}

function shouldReconcileOrders(
  orders: readonly OrderSummary[],
  hasMoreOrders: boolean,
  orderLoadFailed: boolean,
): boolean {
  return orders.some(order => order.status === 'pending')
    || hasMoreOrders
    || orderLoadFailed
    || hasPendingCheckoutInStorage()
}

/**
 * Shared wallet state and sessionStorage SWR cache so prerendered hydration and
 * return navigations render immediately while fresh data revalidates in parallel.
 */
export function useWalletData() {
  const nuxtApp = useNuxtApp()
  const coin = useCoin()
  const { user } = useTcbAuth()

  const ownerUid = useState<string | null>('wallet_owner_uid', () => null)
  const prevAuthUid = useState<string | null>('wallet_prev_auth_uid', () => null)
  const transactions = useState<CoinTransaction[]>('wallet_transactions', () => [])
  const nextSkip = useState<number | null>('wallet_tx_next_skip', () => 0)
  const txError = useState<string>('wallet_tx_error', () => '')
  const txLoading = useState<boolean>('wallet_tx_loading', () => false)
  const rewards = useState<RewardHistoryItem[]>('wallet_rewards', () => [])
  const rewardNextSkip = useState<number | null>('wallet_reward_next_skip', () => 0)
  const rewardLoading = useState<boolean>('wallet_reward_loading', () => false)
  const rewardRestricted = useState<boolean>('wallet_reward_restricted', () => false)
  const rewardError = useState<string>('wallet_reward_error', () => '')
  const orders = useState<OrderSummary[]>('wallet_orders', () => [])
  const orderNextSkip = useState<number | null>('wallet_order_next_skip', () => 0)
  const orderLoading = useState<boolean>('wallet_order_loading', () => false)
  const hydratedForUid = useState<string | null>('wallet_cache_hydrated_uid', () => null)
  const loadedForUid = useState<string | null>('wallet_loaded_uid', () => null)
  const loadedAt = useState<number>('wallet_loaded_at', () => 0)
  const loadedBalance = useState<number | null>('wallet_loaded_balance', () => null)
  const orderLoadFailed = useState<boolean>('wallet_order_load_failed', () => false)
  const reconcileCheckedForUid = useState<string | null>('wallet_reconcile_checked_uid', () => null)
  const reconcileCheckedAt = useState<number>('wallet_reconcile_checked_at', () => 0)

  const hasMore = computed(() => nextSkip.value !== null)
  const rewardHasMore = computed(() => rewardNextSkip.value !== null)
  const orderHasMore = computed(() => orderNextSkip.value !== null)

  function resetStateFor(uid: string | null) {
    ownerUid.value = uid
    txError.value = ''
    transactions.value = []
    nextSkip.value = 0
    txLoading.value = false
    rewards.value = []
    rewardNextSkip.value = 0
    rewardLoading.value = false
    rewardRestricted.value = false
    rewardError.value = ''
    orders.value = []
    orderNextSkip.value = 0
    orderLoading.value = false
    hydratedForUid.value = null
    loadedForUid.value = null
    loadedAt.value = 0
    loadedBalance.value = null
    orderLoadFailed.value = false
    reconcileCheckedForUid.value = null
    reconcileCheckedAt.value = 0
  }

  watch(() => user.value?.id ?? null, (uid) => {
    const prev = prevAuthUid.value
    prevAuthUid.value = uid
    if (uid === null) {
      if (prev !== null)
        resetStateFor(null)
      return
    }
    if (ownerUid.value !== null && ownerUid.value !== uid) {
      resetStateFor(uid)
      return
    }
    ownerUid.value = uid
  }, { immediate: true, flush: 'sync' })

  function isActiveOwner(uid: string): boolean {
    if (user.value?.id)
      return user.value.id === uid
    return ownerUid.value === uid
  }

  function hydrateFromCache(uid: string): boolean {
    if (import.meta.server || !uid || hydratedForUid.value === uid || loadedForUid.value === uid)
      return false
    ownerUid.value = uid
    const snapshot = readWalletSnapshot(uid)
    hydratedForUid.value = uid
    if (!snapshot)
      return false

    if (snapshot.account) {
      const accountState = useState<AccountSnapshot | null>('coin_account', () => null)
      const accountOwner = useState<string | null>('coin_account_uid', () => null)
      if (!accountState.value) {
        accountState.value = snapshot.account
        accountOwner.value = uid
      }
    }
    if (snapshot.signInStatus) {
      const statusState = useState<SignInStatus | null>('signin_status', () => null)
      const signInUid = useState<string | null>('signin_state_uid', () => null)
      if (!statusState.value) {
        statusState.value = snapshot.signInStatus
        signInUid.value = uid
      }
    }
    if (snapshot.signInHistory.length) {
      const historyState = useState<SignInDay[]>('signin_history', () => [])
      const signInUid = useState<string | null>('signin_state_uid', () => null)
      if (!historyState.value.length) {
        historyState.value = snapshot.signInHistory
        signInUid.value = uid
      }
    }

    transactions.value = snapshot.transactions
    nextSkip.value = snapshot.nextSkip
    orders.value = snapshot.orders
    orderNextSkip.value = snapshot.orderNextSkip
    rewards.value = snapshot.rewards
    rewardNextSkip.value = snapshot.rewardNextSkip
    rewardRestricted.value = snapshot.rewardRestricted
    return true
  }

  function persistSnapshot(uid: string) {
    if (import.meta.server || !isActiveOwner(uid))
      return
    const accountState = useState<AccountSnapshot | null>('coin_account', () => null)
    const statusState = useState<SignInStatus | null>('signin_status', () => null)
    const historyState = useState<SignInDay[]>('signin_history', () => [])
    writeWalletSnapshot(uid, {
      savedAt: Date.now(),
      account: accountState.value ?? null,
      transactions: transactions.value.slice(0, 20),
      nextSkip: transactions.value.length <= 20 ? nextSkip.value : (transactions.value.length > 20 ? 20 : nextSkip.value),
      orders: orders.value.slice(0, 10),
      orderNextSkip: orders.value.length <= 10 ? orderNextSkip.value : 10,
      rewards: rewards.value.slice(0, 20),
      rewardNextSkip: rewards.value.length <= 20 ? rewardNextSkip.value : 20,
      rewardRestricted: rewardRestricted.value,
      signInStatus: statusState.value ?? null,
      signInHistory: historyState.value,
    })
  }

  async function loadTransactions(reset = false, targetUid?: string) {
    const uid = targetUid ?? user.value?.id ?? ownerUid.value
    if (!uid || txLoading.value)
      return
    const requestSkip = reset ? 0 : nextSkip.value
    if (requestSkip === null)
      return
    txError.value = ''
    txLoading.value = true
    try {
      const { items, nextSkip: ns } = await coin.listTransactions({ skip: requestSkip, limit: 20 })
      if (!isActiveOwner(uid))
        return
      if (reset)
        transactions.value = items
      else
        transactions.value = [...transactions.value, ...items]
      nextSkip.value = ns
    }
    catch {
      if (isActiveOwner(uid))
        txError.value = '云币明细暂时无法加载，请刷新重试。'
    }
    finally {
      if (isActiveOwner(uid))
        txLoading.value = false
    }
  }

  async function loadRewards(reset = false, targetUid?: string) {
    const uid = targetUid ?? user.value?.id ?? ownerUid.value
    if (!uid || rewardLoading.value)
      return
    const requestSkip = reset ? 0 : rewardNextSkip.value
    if (requestSkip === null)
      return
    rewardLoading.value = true
    rewardError.value = ''
    try {
      const { items, nextSkip: ns, restricted } = await coin.listRewardHistory({ skip: requestSkip, limit: 20 })
      if (!isActiveOwner(uid))
        return
      rewardRestricted.value = restricted === true
      if (requestSkip === 0)
        rewards.value = restricted === true ? [] : items
      else if (restricted !== true)
        rewards.value = [...rewards.value, ...items]
      rewardNextSkip.value = restricted === true ? null : ns
    }
    catch {
      if (isActiveOwner(uid)) {
        rewardNextSkip.value = requestSkip
        rewardError.value = '奖励历史暂时无法加载，请稍后重试。'
      }
    }
    finally {
      if (isActiveOwner(uid))
        rewardLoading.value = false
    }
  }

  async function loadOrders(reset = false, targetUid?: string) {
    const uid = targetUid ?? user.value?.id ?? ownerUid.value
    if (!uid || orderLoading.value)
      return
    const requestSkip = reset ? 0 : orderNextSkip.value
    if (requestSkip === null)
      return
    orderLoading.value = true
    orderLoadFailed.value = false
    try {
      const { items, nextSkip: ns } = await coin.listOrders({ skip: requestSkip, limit: 10 })
      if (!isActiveOwner(uid))
        return
      if (reset)
        orders.value = items
      else
        orders.value = [...orders.value, ...items]
      orderNextSkip.value = ns
    }
    catch (err) {
      console.warn('[wallet] listOrders failed:', err)
      if (isActiveOwner(uid))
        orderLoadFailed.value = true
    }
    finally {
      if (isActiveOwner(uid))
        orderLoading.value = false
    }
  }

  function maybeRunReconcile(
    uid: string,
    callbacks: Array<(paid: number) => void>,
    allowReconcile: boolean,
    force = false,
    waitForLoad?: Promise<void>,
  ) {
    if (!allowReconcile || !isActiveOwner(uid))
      return
    const inflightReconcile = nuxtApp._walletReconcileInflight as { userId: string, promise: Promise<void> } | undefined
    if (inflightReconcile?.userId === uid)
      return
    const hasPendingMarker = hasPendingCheckoutInStorage()
    if (
      !force
      && !hasPendingMarker
      && reconcileCheckedForUid.value === uid
      && Date.now() - reconcileCheckedAt.value < WALLET_FRESH_TTL_MS
    ) {
      return
    }
    if (!shouldReconcileOrders(orders.value, orderHasMore.value, orderLoadFailed.value))
      return

    reconcileCheckedForUid.value = uid
    reconcileCheckedAt.value = Date.now()
    const entry: { userId: string, promise: Promise<void> } = {
      userId: uid,
      promise: Promise.resolve(),
    }
    entry.promise = Promise.resolve(coin.reconcileOrders())
      .then(async ({ paid }) => {
        if (paid > 0 && isActiveOwner(uid)) {
          notifyWalletChange()
          for (const cb of callbacks)
            cb(paid)
          await waitForLoad
          if (isActiveOwner(uid)) {
            await Promise.all([
              coin.refresh({ force: true, ...(user.value?.id === uid ? {} : { userId: uid }) }),
              loadTransactions(true, uid),
              loadOrders(true, uid),
            ])
            persistSnapshot(uid)
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (nuxtApp._walletReconcileInflight === entry)
          nuxtApp._walletReconcileInflight = undefined
      })
    nuxtApp._walletReconcileInflight = entry
  }

  async function loadInitialWallet(
    uid: string,
    options?: { onPaidReconcile?: (paid: number) => void, force?: boolean, allowReconcile?: boolean },
  ): Promise<void> {
    if (!uid || import.meta.server)
      return
    ownerUid.value = uid
    hydrateFromCache(uid)

    const allowReconcile = options?.allowReconcile !== false
    const currentAccount = coin.account?.value
    const balanceChanged = currentAccount != null
      && loadedBalance.value !== null
      && currentAccount.coin !== loadedBalance.value
    const force = Boolean(options?.force || txError.value || orderLoadFailed.value) || balanceChanged
    if (!force && loadedForUid.value === uid && Date.now() - loadedAt.value < WALLET_FRESH_TTL_MS) {
      maybeRunReconcile(
        uid,
        options?.onPaidReconcile ? [options.onPaidReconcile] : [],
        allowReconcile,
        false,
      )
      return
    }

    const inflight = nuxtApp._walletInitialLoadInflight as WalletInitialLoadInflight | undefined
    if (inflight?.userId === uid) {
      if (options?.onPaidReconcile && allowReconcile)
        inflight.callbacks.push(options.onPaidReconcile)
      await inflight.promise
      maybeRunReconcile(
        uid,
        options?.onPaidReconcile ? [options.onPaidReconcile] : [],
        allowReconcile,
        force,
      )
      return
    }

    const callbacks: Array<(paid: number) => void> = options?.onPaidReconcile
      ? [options.onPaidReconcile]
      : []

    const refreshCoinArg = user.value?.id === uid
      ? undefined
      : { userId: uid }

    const run = (async () => {
      const ordersPromise = loadOrders(true, uid)
      const initialLoad = Promise.all([
        refreshCoinArg ? coin.refresh(refreshCoinArg) : coin.refresh(),
        loadTransactions(true, uid),
        ordersPromise,
        loadRewards(true, uid),
      ]).then(() => undefined)

      void ordersPromise.then(() => {
        if (isActiveOwner(uid))
          maybeRunReconcile(uid, callbacks, allowReconcile, force, initialLoad)
      })

      await initialLoad
      if (isActiveOwner(uid)) {
        loadedForUid.value = uid
        loadedAt.value = Date.now()
        loadedBalance.value = coin.account?.value?.coin ?? null
        persistSnapshot(uid)
      }
    })()

    const entry: WalletInitialLoadInflight = { userId: uid, promise: run, callbacks }
    nuxtApp._walletInitialLoadInflight = entry
    try {
      await run
    }
    finally {
      if (nuxtApp._walletInitialLoadInflight === entry)
        nuxtApp._walletInitialLoadInflight = undefined
    }
  }

  return {
    transactions,
    txLoading,
    txError,
    hasMore,
    loadTransactions,
    rewards,
    rewardLoading,
    rewardRestricted,
    rewardError,
    rewardHasMore,
    loadRewards,
    orders,
    orderLoading,
    orderLoadFailed,
    orderHasMore,
    loadOrders,
    hydrateFromCache,
    loadInitialWallet,
  }
}

/**
 * Kick off wallet SWR hydration and parallel API fetches immediately after
 * bootstrapFromCookie() succeeds, before OIDC userinfo completes.
 */
export async function prefetchWalletOnSession(asset: 'coin' | 'ai-points' = 'coin'): Promise<void> {
  if (import.meta.server || asset === 'ai-points')
    return
  const auth = useYunleAuthClient()
  const { data } = await auth.getSession()
  const uid = data?.session?.user?.id || useUserSession().user.value?.uid
  if (!uid)
    return

  const walletData = useWalletData()
  const { useSignIn } = await import('~/composables/useSignIn')
  const signIn = useSignIn()
  await Promise.all([
    walletData.loadInitialWallet(uid, { allowReconcile: false }),
    signIn.fetchStatus(uid),
    signIn.fetchHistory(uid),
  ])
}
