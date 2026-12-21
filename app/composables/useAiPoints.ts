import type {
  AiPointAccount,
  AiPointAccountResponse,
  AiPointExchangeResult,
  AiPointTransaction,
} from '~/types/ai-points'
import { listAiPointTransactions } from '@yunlefun/auth/ledger'

export function useAiPoints() {
  const callRest = useYunleRest()
  const { user } = useTcbAuth()
  const account = shallowRef<AiPointAccount | null>(null)
  const transactions = shallowRef<AiPointTransaction[]>([])
  const nextCursor = shallowRef<string | null>(null)
  const loading = shallowRef(false)
  const loadingMore = shallowRef(false)
  const error = shallowRef<string | null>(null)
  const hasMore = computed(() => nextCursor.value !== null)
  let requestEpoch = 0

  function reset() {
    requestEpoch += 1
    account.value = null
    transactions.value = []
    nextCursor.value = null
    loading.value = false
    loadingMore.value = false
    error.value = null
  }

  async function refresh(): Promise<void> {
    if (!user.value || import.meta.server) {
      reset()
      return
    }
    if (loading.value)
      return
    const epoch = ++requestEpoch
    const requestedUserId = user.value.id
    loading.value = true
    loadingMore.value = false
    error.value = null
    try {
      const [accountResponse, transactionPage] = await Promise.allSettled([
        callRest<AiPointAccountResponse>('/v1/billing/ai-points/account', { method: 'GET', requiresAuth: true }),
        listAiPointTransactions(callRest),
      ])
      if (epoch !== requestEpoch || user.value?.id !== requestedUserId)
        return
      if (accountResponse.status === 'fulfilled')
        account.value = accountResponse.value.account
      if (transactionPage.status === 'fulfilled') {
        transactions.value = transactionPage.value.items
        nextCursor.value = transactionPage.value.nextCursor
      }
      if (accountResponse.status === 'rejected')
        error.value = 'AI 点数余额暂时无法更新，请刷新重试。'
      else if (transactionPage.status === 'rejected')
        error.value = 'AI 点数明细暂时无法加载，请刷新重试。'
    }
    finally {
      if (epoch === requestEpoch)
        loading.value = false
    }
  }

  async function loadMore(): Promise<void> {
    if (!user.value || import.meta.server || !nextCursor.value || loadingMore.value)
      return
    const epoch = requestEpoch
    const requestedUserId = user.value.id
    const cursor = nextCursor.value
    loadingMore.value = true
    error.value = null
    try {
      const page = await listAiPointTransactions(callRest, { cursor })
      if (epoch !== requestEpoch || user.value?.id !== requestedUserId)
        return
      transactions.value = [...transactions.value, ...page.items]
      nextCursor.value = page.nextCursor
    }
    catch {
      if (epoch === requestEpoch)
        error.value = 'AI 点数明细暂时无法加载，请刷新重试。'
    }
    finally {
      if (epoch === requestEpoch)
        loadingMore.value = false
    }
  }

  watch(() => user.value?.id, (current, previous) => {
    if (current === previous)
      return
    reset()
    if (current)
      void refresh()
  })

  return {
    account: readonly(account),
    transactions: readonly(transactions),
    loading: readonly(loading),
    loadingMore: readonly(loadingMore),
    error: readonly(error),
    hasMore: readonly(hasMore),
    refresh,
    loadMore,
    applyExchange(result: AiPointExchangeResult) {
      // 重试返回的是原交易快照，不能覆盖之后的点数变动。
      if (!result.deduped)
        account.value = result.account
      // 让旧查询失效，避免兑换前的快照覆盖刚到账的余额。
      requestEpoch += 1
      loading.value = false
      void refresh()
    },
  }
}
