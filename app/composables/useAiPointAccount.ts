import type { AiPointAccount, AiPointAccountResponse } from '~/types/ai-points'

interface PointRequest {
  uid: string
  epoch: number
  promise: Promise<void>
}

/** 只共享账户快照。流水与分页状态由钱包单独维护。 */
export function useAiPointAccount() {
  const app = useNuxtApp()
  const { user } = useTcbAuth()
  const callRest = useYunleRest()
  const epoch = useState('auth_epoch', () => 0)
  const snapshot = useState<{ uid: string, epoch: number, account: AiPointAccount } | null>('wallet_ai_account', () => null)
  const loading = useState('wallet_ai_loading', () => false)
  const account = computed(() => {
    const value = snapshot.value
    return value && value.uid === user.value?.id && value.epoch === epoch.value ? value.account : null
  })

  function invalidate() {
    app._walletPointRequest = undefined
    loading.value = false
  }

  watch([() => user.value?.id, epoch], () => {
    if (!account.value)
      snapshot.value = null
    const request = app._walletPointRequest as PointRequest | undefined
    if (request && (request.uid !== user.value?.id || request.epoch !== epoch.value))
      invalidate()
  }, { flush: 'sync', immediate: true })

  function refresh(force = false): Promise<void> {
    const uid = user.value?.id
    if (!uid || import.meta.server)
      return Promise.resolve()
    const pending = app._walletPointRequest as PointRequest | undefined
    if (!force && pending?.uid === uid && pending.epoch === epoch.value)
      return pending.promise

    const session = epoch.value
    loading.value = true
    let request: PointRequest
    const promise = callRest<AiPointAccountResponse>('/v1/billing/ai-points/account', { method: 'GET', requiresAuth: true })
      .then((response) => {
        if (app._walletPointRequest !== request || user.value?.id !== uid || epoch.value !== session)
          return
        if (!Number.isSafeInteger(response?.account?.availableMicroPoints))
          throw new Error('点数余额暂不可用')
        snapshot.value = { uid, epoch: session, account: response.account }
      })
      .finally(() => {
        if (app._walletPointRequest === request)
          invalidate()
      })
    request = { uid, epoch: session, promise }
    app._walletPointRequest = request
    return promise
  }

  function applyReceipt(value: AiPointAccount, deduped: boolean) {
    const uid = user.value?.id
    if (!uid)
      return
    invalidate()
    // 幂等重试返回的余额属于原始交易，不能覆盖此后的消费。
    if (!deduped && Number.isSafeInteger(value.availableMicroPoints))
      snapshot.value = { uid, epoch: epoch.value, account: value }
  }

  return { account, loading: readonly(loading), refresh, applyReceipt }
}
