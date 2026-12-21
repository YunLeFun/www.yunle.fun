// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import WalletAiPointExchange from '../app/components/wallet/WalletAiPointExchange.vue'
import { useAiPointExchange } from '../app/composables/useAiPointExchange'

const h = vi.hoisted(() => ({ state: {} as Record<string, any> }))
mockNuxtImport('useYunleAuthClient', () => () => ({
  getSession: async () => ({
    data: { session: h.state.user?.value ? { access_token: 'user-jwt', user: { id: h.state.user.value.id } } : null },
    error: null,
  }),
}))
mockNuxtImport('useTcbAuth', () => () => ({ user: h.state.user }))
mockNuxtImport('useCoin', () => () => ({
  refresh: h.state.refreshCoin,
  applyReceipt: h.state.applyCoin,
  balance: ref(20),
  account: ref({ coin: 20 }),
  error: ref(null),
  loading: ref(false),
}))
const Harness = defineComponent({
  setup() {
    h.state.flow = useAiPointExchange()
    return () => null
  },
})
const result = { exchangeId: 'receipt', coinAmount: 10, creditedMicroPoints: 100_000, coinBalance: 90, account: {}, deduped: false }

describe('aI exchange request lifecycle', () => {
  beforeEach(() => {
    sessionStorage.clear()
    h.state.user = ref({ id: 'user-1' })
    h.state.callFunction = vi.fn()
    h.state.refreshCoin = vi.fn()
    h.state.applyCoin = vi.fn()
    vi.spyOn($fetch, 'raw').mockImplementation((async (_url: string, init: { body?: Record<string, unknown>, query?: Record<string, unknown> }) => {
      const res = await h.state.callFunction({ name: 'account-api', data: init.body ?? init.query ?? {} })
      return { ok: true, status: 200, _data: res?.result }
    }) as never)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    sessionStorage.clear()
  })

  it('separates a test-account restriction from a temporary policy failure', async () => {
    const wrapper = await mountSuspended(Harness)
    h.state.callFunction.mockResolvedValueOnce({ result: {
      ok: false,
      code: 'synthetic_action_forbidden',
      error: '测试账号暂不支持此功能',
      retryable: false,
    } })
    await h.state.flow.refresh()
    expect(h.state.flow.restricted.value).toBe(true)
    expect(h.state.flow.error.value).toBe('')
    expect(await h.state.flow.exchange(10, 10)).toBeNull()
    expect(h.state.callFunction).toHaveBeenCalledOnce()

    h.state.callFunction.mockRejectedValueOnce(new Error('network unavailable'))
    await h.state.flow.refresh()
    expect(h.state.flow.restricted.value).toBe(false)
    expect(h.state.flow.error.value).toBe('兑换服务暂不可用，请稍后重试。')
    wrapper.unmount()
  })

  it('renders the capability notice instead of a failed-service message and exchange controls', async () => {
    h.state.callFunction.mockResolvedValue({ result: {
      ok: false,
      code: 'synthetic_action_forbidden',
      error: '测试账号暂不支持此功能',
      retryable: false,
    } })
    const wrapper = await mountSuspended(WalletAiPointExchange, {
      props: { availableMicroPoints: 68_009 },
      global: { stubs: { AppModal: true } },
    })
    await flushPromises()
    expect(wrapper.get('[data-testid="test-account-ai-point-exchange"]').text()).toContain('测试账号暂不支持 AI 点数兑换')
    expect(wrapper.text()).toContain('可查看已有 AI 点数和流水')
    expect(wrapper.text()).not.toContain('服务暂不可用')
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('button').exists()).toBe(false)
    wrapper.unmount()
  })

  it('keeps the normal exchange form available when the server allows it', async () => {
    h.state.callFunction.mockResolvedValue({ result: { enabled: true, pointsPerCoin: 10, minCoin: 1, maxCoin: 100 } })
    const wrapper = await mountSuspended(WalletAiPointExchange, {
      props: { availableMicroPoints: 68_009 },
      global: { stubs: { AppModal: true } },
    })
    await flushPromises()
    expect(wrapper.find('form').exists()).toBe(true)
    expect(wrapper.find('[data-testid="test-account-ai-point-exchange"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('兑换 AI 点数')
    wrapper.unmount()
  })

  it('does not apply an old account restriction after the signed-in user changes', async () => {
    const wrapper = await mountSuspended(Harness)
    let complete!: (value: unknown) => void
    h.state.callFunction.mockImplementation(() => new Promise(resolve => complete = resolve))
    const refresh = h.state.flow.refresh()
    await vi.waitFor(() => expect(complete).toBeTypeOf('function'))
    h.state.user.value = { id: 'user-2' }
    complete({ result: { ok: false, code: 'synthetic_action_forbidden' } })
    await refresh
    await flushPromises()
    expect(h.state.flow.restricted.value).toBe(false)
    expect(h.state.flow.error.value).toBe('')
    expect(h.state.applyCoin).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('keeps the same idempotency key after a lost response and a component remount', async () => {
    let wrapper = await mountSuspended(Harness)
    h.state.callFunction.mockRejectedValueOnce(new Error('network response lost'))
    expect(await h.state.flow.exchange(10, 10)).toBeNull()
    await flushPromises()
    const firstRequest = h.state.callFunction.mock.calls[0][0]
    expect(h.state.flow.pending.value).toBeTruthy()
    expect(sessionStorage.getItem('wallet-ai-point-exchange')).toContain(firstRequest.data.idempotencyKey)
    wrapper.unmount()
    wrapper = await mountSuspended(Harness)
    h.state.callFunction.mockResolvedValueOnce({ result })
    await h.state.flow.exchange(20, 30)
    expect(h.state.callFunction.mock.calls[1][0]).toEqual(firstRequest)
    expect(h.state.flow.pending.value).toBeNull()
    expect(h.state.refreshCoin).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('keeps a confirmed receipt even if the balance refresh fails', async () => {
    const wrapper = await mountSuspended(Harness)
    h.state.callFunction.mockResolvedValueOnce({ result })
    h.state.refreshCoin.mockRejectedValueOnce(new Error('offline'))
    expect(await h.state.flow.exchange(10, 10)).toEqual(result)
    expect(h.state.applyCoin).toHaveBeenCalledWith(90)
    expect(h.state.flow.pending.value).toBeNull()
    expect(h.state.flow.error.value).toBe('')
    wrapper.unmount()
  })

  it('keeps the original request when a receipt does not match the reviewed amount', async () => {
    const wrapper = await mountSuspended(Harness)
    h.state.callFunction.mockResolvedValueOnce({ result: { ...result, coinAmount: 20 } })
    expect(await h.state.flow.exchange(10, 10)).toBeNull()
    expect(h.state.flow.pending.value.coinAmount).toBe(10)
    wrapper.unmount()
  })

  it('blocks duplicate submissions while one is in flight', async () => {
    const wrapper = await mountSuspended(Harness)
    let complete!: (value: unknown) => void
    h.state.callFunction.mockImplementation(() => new Promise(resolve => complete = resolve))
    const first = h.state.flow.exchange(10, 10)
    await h.state.flow.exchange(10, 10)
    expect(h.state.callFunction).toHaveBeenCalledOnce()
    complete({ result })
    await first
    expect(h.state.flow.submitting.value).toBe(false)
    wrapper.unmount()
  })

  it('allows editing again after an explicit rejection, and refreshes the server policy', async () => {
    const wrapper = await mountSuspended(Harness)
    h.state.callFunction.mockResolvedValueOnce({ result: { rejected: true, message: '兑换比例已更新' } })
      .mockResolvedValueOnce({ result: { enabled: true, pointsPerCoin: 20, minCoin: 1, maxCoin: 10_000 } })
    await h.state.flow.exchange(10, 10)
    expect(h.state.flow.pending.value).toBeNull()
    expect(h.state.flow.policy.value.pointsPerCoin).toBe(20)
    expect(h.state.flow.error.value).toBe('兑换比例已更新')
    wrapper.unmount()
  })

  it('does not apply a completed response to a different signed-in user', async () => {
    const wrapper = await mountSuspended(Harness)
    let complete!: (value: unknown) => void
    h.state.callFunction.mockImplementation(() => new Promise(resolve => complete = resolve))
    const first = h.state.flow.exchange(10, 10)
    await vi.waitFor(() => expect(complete).toBeTypeOf('function'))
    h.state.user.value = { id: 'user-2' }
    complete({ result })
    expect(await first).toBeNull()
    expect(h.state.refreshCoin).not.toHaveBeenCalled()
    expect(h.state.flow.pending.value).toBeNull()
    wrapper.unmount()
  })
})
