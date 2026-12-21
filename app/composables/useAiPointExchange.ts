import type { AiPointExchangePolicy, AiPointExchangeResult } from '~/types/ai-points'
import { useSessionStorage } from '@vueuse/core'
import { isTestAccountFeatureRestriction } from '~/utils/account-feature-restriction'

interface ExchangeIntent {
  userId: string
  coinAmount: number
  pointsPerCoin: number
  idempotencyKey: string
}

export function useAiPointExchange(coin = useCoin()) {
  const callRest = useYunleRest()
  const points = useAiPointAccount()
  const { user } = useTcbAuth()
  const policy = shallowRef<AiPointExchangePolicy | null>(null)
  const loading = shallowRef(false)
  const submitting = shallowRef(false)
  const error = shallowRef('')
  const restricted = shallowRef(false)
  // 刷新或切换资产后仍可重试同一笔请求，不因响应丢失而重新扣款。
  const storedIntent = useSessionStorage<ExchangeIntent | null>('wallet-ai-point-exchange', null, {
    serializer: { read: JSON.parse, write: JSON.stringify },
  })
  const pending = computed(() => storedIntent.value?.userId === user.value?.id ? storedIntent.value : null)
  let epoch = 0

  async function refresh() {
    if (!user.value || import.meta.server)
      return
    const requestEpoch = ++epoch
    const userId = user.value.id
    loading.value = true
    error.value = ''
    restricted.value = false
    try {
      const raw = await callRest<unknown>('/v1/billing/ai-points/exchange-policy', { method: 'GET', requiresAuth: true })
      if (requestEpoch !== epoch || user.value?.id !== userId)
        return
      if (isTestAccountFeatureRestriction(raw)) {
        restricted.value = true
        policy.value = null
        return
      }
      const value = raw as AiPointExchangePolicy
      if (typeof value?.enabled !== 'boolean' || !Number.isSafeInteger(value.pointsPerCoin) || value.pointsPerCoin <= 0
        || !Number.isSafeInteger(value.minCoin) || value.minCoin < 1 || !Number.isSafeInteger(value.maxCoin) || value.maxCoin < value.minCoin) {
        throw new Error('兑换规则暂不可用')
      }
      policy.value = value
    }
    catch {
      if (requestEpoch === epoch) {
        policy.value = null
        error.value = '兑换服务暂不可用，请稍后重试。'
      }
    }
    finally {
      if (requestEpoch === epoch)
        loading.value = false
    }
  }

  async function exchange(coinAmount: number, pointsPerCoin: number): Promise<AiPointExchangeResult | null> {
    if (submitting.value || restricted.value || import.meta.server || !user.value)
      return null
    const userId = user.value.id
    const intent = pending.value ?? { userId, coinAmount, pointsPerCoin, idempotencyKey: crypto.randomUUID() }
    storedIntent.value = intent
    submitting.value = true
    error.value = ''
    try {
      const result = await callRest<AiPointExchangeResult | { rejected: true, message: string }>(
        '/v1/billing/ai-points/exchanges',
        { method: 'POST', body: { coinAmount: intent.coinAmount, pointsPerCoin: intent.pointsPerCoin, idempotencyKey: intent.idempotencyKey }, requiresAuth: true },
      )
      if (user.value?.id !== userId)
        return null
      if ('rejected' in result) {
        if (result.rejected !== true)
          throw new Error('兑换结果无效')
        storedIntent.value = null
        await Promise.allSettled([refresh(), coin.refresh({ force: true })])
        if (user.value?.id === userId)
          error.value = result.message
        return null
      }
      if (!result.exchangeId || result.coinAmount !== intent.coinAmount
        || !Number.isSafeInteger(result.creditedMicroPoints) || result.creditedMicroPoints !== intent.coinAmount * intent.pointsPerCoin * 1_000
        || !Number.isSafeInteger(result.coinBalance) || result.coinBalance < 0 || !result.account) {
        throw new Error('兑换结果无效')
      }
      storedIntent.value = null
      if (!result.deduped)
        coin.applyReceipt(result.coinBalance)
      points.applyReceipt(result.account, result.deduped)
      notifyWalletChange()
      // 回执已确认成交，刷新失败不能再提示用户重试兑换。
      await Promise.allSettled([coin.refresh({ force: true })])
      return user.value?.id === userId ? result : null
    }
    catch {
      if (user.value?.id === userId)
        error.value = '结果待确认，重试不会重复扣币。'
      return null
    }
    finally {
      submitting.value = false
    }
  }

  watch(() => user.value?.id, () => {
    epoch += 1
    policy.value = null
    error.value = ''
    loading.value = false
    restricted.value = false
  })

  return { policy: readonly(policy), loading: readonly(loading), submitting: readonly(submitting), error: readonly(error), restricted: readonly(restricted), pending, refresh, exchange }
}
