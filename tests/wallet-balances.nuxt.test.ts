// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import { clearNuxtState } from '#imports'
import WalletQuickBalances from '../app/components/wallet/WalletQuickBalances.vue'
import { useAiPointExchange } from '../app/composables/useAiPointExchange'
import { useWalletBalances } from '../app/composables/useWalletBalances'
import { walletChangeKey } from '../app/utils/wallet-sync'

const user = ref<{ id: string } | null>({ id: 'one' })
const rest = vi.fn()
mockNuxtImport('useTcbAuth', () => () => ({ user }))
mockNuxtImport('useYunleRest', () => () => rest)

let coin = 100
let units = 1500
let store!: ReturnType<typeof useWalletBalances>
let exchange!: ReturnType<typeof useAiPointExchange>
const Harness = defineComponent({
  components: { WalletQuickBalances },
  setup() {
    store = useWalletBalances()
    exchange = useAiPointExchange(store.coin)
    return {}
  },
  template: '<WalletQuickBalances />',
})
const accountPath = '/v1/billing/ai-points/account'

describe('shared wallet balances', () => {
  beforeEach(() => {
    clearNuxtState()
    sessionStorage.clear()
    localStorage.removeItem(walletChangeKey)
    user.value = { id: 'one' }
    coin = 100
    units = 1500
    rest.mockReset().mockImplementation(async (path: string) => {
      if (path === '/v1/account/me')
        return { coin, membership: { isActive: false } }
      if (path === accountPath)
        return { account: { availableMicroPoints: units } }
      if (path.endsWith('/exchanges')) {
        coin -= 1
        units += 10000
        return { exchangeId: 'receipt', coinAmount: 1, coinBalance: coin, creditedMicroPoints: 10000, account: { availableMicroPoints: units }, deduped: false }
      }
      if (path.endsWith('/deductions'))
        return { balance: --coin, deduped: false }
      throw new Error(path)
    })
  })

  it('shares balance-only requests and updates open links after exchange, recharge and spending', async () => {
    const wrapper = await mountSuspended(Harness)
    await flushPromises()
    expect(rest).toHaveBeenCalledTimes(2)
    const label = (id: string) => wrapper.get(`[data-testid="account-${id}-link"]`).attributes('aria-label')
    expect(label('wallet')).toContain('100 云币')
    expect(label('points')).toContain('1.5 点')
    await exchange.exchange(1, 10)
    expect(label('wallet')).toContain('99 云币')
    expect(label('points')).toContain('11.5 点')
    expect(localStorage.getItem(walletChangeKey)).toMatch(/^\d+$/)
    coin += 100
    await store.coin.refresh({ throwOnError: true })
    expect(label('wallet')).toContain('199 云币')
    await store.coin.deduct({ appId: 'demo', amount: 1, bizId: 'test' })
    expect(label('wallet')).toContain('198 云币')
    units = 0
    window.dispatchEvent(new StorageEvent('storage', { key: walletChangeKey }))
    await flushPromises()
    expect(label('points')).toContain('0 点')
    units = 5
    window.dispatchEvent(new Event('focus'))
    await flushPromises()
    expect(label('points')).toContain('<0.01 点')
    wrapper.unmount()
  })

  it('keeps a late response from the previous user out of the new account', async () => {
    const wrapper = await mountSuspended(Harness)
    await flushPromises()
    let finish!: () => void
    rest.mockReturnValueOnce(new Promise((resolve) => {
      finish = () => resolve({ account: { availableMicroPoints: 999 } })
    }))
    const previous = store.points.refresh()
    coin = 0
    units = 50
    user.value = { id: 'two' }
    await flushPromises()
    finish()
    await previous
    expect(store.balances.value).toEqual({ coin: 0, points: 50 })
    wrapper.unmount()
  })

  it('ignores a delayed snapshot after exchange and clears balances on logout', async () => {
    const wrapper = await mountSuspended(Harness)
    await flushPromises()
    let finish!: () => void
    rest.mockReturnValueOnce(new Promise((resolve) => {
      finish = () => resolve({ account: { availableMicroPoints: 1 } })
    }))
    const previous = store.points.refresh()
    await exchange.exchange(1, 10)
    finish()
    await previous
    expect(store.balances.value).toEqual({ coin: 99, points: 11500 })
    user.value = null
    await flushPromises()
    expect(store.balances.value).toEqual({ coin: null, points: null })
    wrapper.unmount()
  })
})
