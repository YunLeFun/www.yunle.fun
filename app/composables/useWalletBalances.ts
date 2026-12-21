import { createSharedComposable, useEventListener } from '@vueuse/core'
import { walletChangeKey } from '~/utils/wallet-sync'

// 只在资产入口可见时监听。多个入口同时展示也只触发一组请求。
const useVisibleBalances = createSharedComposable(() => {
  const { user } = useTcbAuth()
  const coin = useCoin()
  const points = useAiPointAccount()
  const balances = computed(() => ({
    coin: user.value ? coin.account.value?.coin ?? null : null,
    points: points.account.value?.availableMicroPoints ?? null,
  }))
  async function refresh(force = false) {
    if (!user.value)
      return
    await Promise.allSettled([coin.refresh({ force }), points.refresh(force)])
  }

  if (import.meta.client) {
    useEventListener(window, 'focus', () => refresh())
    useEventListener(document, 'visibilitychange', () => {
      if (!document.hidden)
        void refresh()
    })
    useEventListener(window, 'pageshow', event => event.persisted && refresh())
    useEventListener(window, 'storage', (event) => {
      if (event.key === walletChangeKey)
        void refresh(true)
    })
  }

  return { coin, points, balances, refresh }
})

export function useWalletBalances(loadOnMount = true) {
  const shared = useVisibleBalances()
  const { user } = useTcbAuth()
  if (loadOnMount) {
    onMounted(() => {
      watch(() => user.value?.id, (uid) => {
        if (uid)
          void shared.refresh()
      }, { immediate: true })
    })
  }
  return shared
}
