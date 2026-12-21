import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
// @vitest-environment nuxt
import { useRuntimeConfig } from '#imports'
import { usePaymentFlow } from '../app/composables/usePaymentFlow'

const PENDING_KEY = 'test:payment-flow'
const h = vi.hoisted(() => ({
  app: {} as { callFunction: ReturnType<typeof vi.fn> },
  auth: {} as { getSession: ReturnType<typeof vi.fn> },
  onPaid: vi.fn(),
}))

mockNuxtImport('useYunleAuthClient', () => () => h.auth)

const Harness = defineComponent({
  setup() {
    const flow = usePaymentFlow({
      pendingKey: PENDING_KEY,
      onPaid: () => h.onPaid(),
    })
    flow.resume()
    return flow
  },
  template: '<span data-testid="phase">{{ phase }}</span>',
})

describe('payment flow', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    const pub = useRuntimeConfig().public
    pub.financeOrigin = 'https://api.yunle.fun'
    pub.enableWechatCheckoutRouting = false
    localStorage.clear()
    sessionStorage.clear()
    sessionStorage.setItem(PENDING_KEY, JSON.stringify({
      outTradeNo: 'YLF-PAID',
      payType: 'native',
      startedAt: Date.now(),
    }))
    h.app = {
      callFunction: vi.fn().mockResolvedValue({
        result: { status: 'paid', transactionId: 'wx-1', paidAt: Date.now() },
      }),
    }
    h.auth = {
      getSession: vi.fn().mockResolvedValue({
        data: { session: { access_token: 'pay-jwt', user: { id: 'legacy-user' } } },
        error: null,
      }),
    }
    h.onPaid = vi.fn()
    vi.spyOn($fetch, 'raw').mockImplementation((async (url: string, init: { method?: string, body?: Record<string, unknown> }) => {
      let data: Record<string, unknown> | undefined = init.body
      if (url.endsWith('/v1/payments/wechat/writer-selection'))
        data = { ...(init.body ?? {}), action: 'selectOrderWriter' }
      else if (url.endsWith('/v1/payments/wechat/orders') && init.method === 'POST')
        data = { ...(init.body ?? {}), action: init.body?.expectedOrder !== undefined ? 'createDelegatedOrder' : 'createOrder' }
      else if (url.includes('/v1/payments/wechat/orders/') && init.method === 'GET')
        data = { action: 'queryOrder', outTradeNo: decodeURIComponent(url.split('/v1/payments/wechat/orders/')[1]!) }
      const res = await h.app.callFunction({ name: 'wxpay-order', data })
      return { ok: true, status: 200, _data: res?.result }
    }) as never)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
    localStorage.clear()
    sessionStorage.clear()
  })

  it.each(['reset', 'prepareConfirm'] as const)('ignores the result of an order queried before %s', async (action) => {
    let finish!: () => void
    h.app.callFunction.mockReturnValueOnce(new Promise((resolve) => {
      finish = () => resolve({ result: { status: 'paid' } })
    }))
    const wrapper = await mountSuspended(Harness)
    await vi.advanceTimersByTimeAsync(5000)
    expect(h.app.callFunction).toHaveBeenCalledTimes(1)
    wrapper.vm[action]()
    finish()
    await flushPromises()
    expect(h.onPaid).not.toHaveBeenCalled()
    expect(wrapper.vm.phase).toBe('confirm')
    wrapper.unmount()
  })

  it('does not report success until the refreshed entitlement is visible', async () => {
    let finishRefresh!: () => void
    h.onPaid.mockReturnValue(new Promise<void>((resolve) => {
      finishRefresh = resolve
    }))
    const wrapper = await mountSuspended(Harness)

    await vi.advanceTimersByTimeAsync(5000)
    await flushPromises()

    expect(h.app.callFunction).toHaveBeenCalledWith({
      name: 'wxpay-order',
      data: { action: 'queryOrder', outTradeNo: 'YLF-PAID' },
    })
    expect(wrapper.get('[data-testid="phase"]').text()).toBe('paying')

    finishRefresh()
    await flushPromises()

    expect(wrapper.get('[data-testid="phase"]').text()).toBe('success')
    wrapper.unmount()
  })
  it('pins the authority and request ID before sending, including retries after reload and flag rollback', async () => {
    sessionStorage.clear()
    useRuntimeConfig().public.enableWechatCheckoutRouting = true
    const oldLocks = Object.getOwnPropertyDescriptor(navigator, 'locks')
    Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: (_key: string, next: () => unknown) => next() } })
    h.auth.getSession.mockResolvedValue({ data: { session: { access_token: 'fixture', user: { id: 'legacy-user' } } } })
    const product = { orderType: 'recharge_coin', appId: 'yunle', coin: 100 }
    const outTradeNo = `YGZ${'a'.repeat(29)}`
    const submissions: string[] = []
    h.app.callFunction.mockImplementation(async ({ data }) => {
      if (data.action === 'selectOrderWriter')
        return { result: { writer: 'guangzhou', outTradeNo } }
      if (data.action === 'queryOrder')
        return { result: { status: 'paid', transactionId: 'tx', paidAt: Date.now() } }
      expect(data.action).toBe('createDelegatedOrder')
      const key = Object.keys(localStorage).find(k => k.startsWith('wxpay:intent:'))
      expect(JSON.parse(localStorage.getItem(key!)!).requestId).toBe(data.requestId)
      submissions.push(data.requestId)
      if (submissions.length === 1)
        throw new Error('Lost response')
      if (submissions.length === 2)
        return { result: { outTradeNo, payType: 'native', status: 'pending' } }
      return { result: { outTradeNo, payType: 'native', codeUrl: 'weixin://wxpay/bizpayurl?fixture' } }
    })
    try {
      const initial = await mountSuspended(Harness)
      await initial.vm.createPayment(product)
      expect(initial.vm.phase).toBe('fail')
      initial.vm.reset()
      initial.unmount()
      useRuntimeConfig().public.enableWechatCheckoutRouting = false
      const retry = await mountSuspended(Harness)
      await retry.vm.createPayment(product)
      expect(retry.vm.phase).toBe('fail')
      await retry.vm.createPayment(product)
      expect(retry.vm.phase).toBe('paying')
      expect(submissions).toHaveLength(3)
      expect(new Set(submissions).size).toBe(1)
      expect(submissions[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
      await vi.advanceTimersByTimeAsync(5000)
      await flushPromises()
      expect(retry.vm.phase).toBe('success')
      expect(Object.keys(localStorage).filter(k => k.startsWith('wxpay:intent:'))).toEqual([])
      expect(h.app.callFunction.mock.calls.filter(([input]) => input.data.action === 'selectOrderWriter')).toHaveLength(1)
      retry.unmount()
    }
    finally {
      if (oldLocks)
        Object.defineProperty(navigator, 'locks', oldLocks)
      else Reflect.deleteProperty(navigator, 'locks')
    }
  })

  it('routes selectOrderWriter, createDelegatedOrder, and queryOrder directly to REST /v1/payments/wechat/* over Bearer HTTP', async () => {
    sessionStorage.clear()
    const pub = useRuntimeConfig().public
    pub.financeOrigin = 'https://api.yunle.fun'
    pub.enableWechatCheckoutRouting = true
    const oldLocks = Object.getOwnPropertyDescriptor(navigator, 'locks')
    Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: (_key: string, next: () => unknown) => next() } })
    h.auth.getSession.mockResolvedValue({
      data: { session: { access_token: 'pay-jwt', user: { id: 'u-pay', user_metadata: { is_anonymous: false } } } },
      error: null,
    })
    const outTradeNo = `YGZ${'b'.repeat(29)}`
    const rawFetch = vi.fn().mockImplementation(async (url: string, init: { method?: string, body?: Record<string, unknown> }) => {
      if (url.endsWith('/v1/payments/wechat/writer-selection'))
        return { ok: true, status: 200, _data: { writer: 'guangzhou', outTradeNo } }
      if (url.endsWith('/v1/payments/wechat/orders') && init.method === 'POST')
        return { ok: true, status: 200, _data: { outTradeNo, payType: 'native', codeUrl: 'weixin://wxpay/bizpayurl?http' } }
      if (url.endsWith(`/v1/payments/wechat/orders/${outTradeNo}`) && init.method === 'GET')
        return { ok: true, status: 200, _data: { status: 'paid', transactionId: 'wx-http', paidAt: Date.now() } }
      throw new Error(`Unexpected request: ${init.method} ${url}`)
    })
    vi.spyOn($fetch, 'raw').mockImplementation(rawFetch as never)
    try {
      const wrapper = await mountSuspended(Harness)
      await wrapper.vm.createPayment({ orderType: 'recharge_coin', appId: 'yunle', coin: 100 })
      expect(wrapper.vm.phase).toBe('paying')
      await vi.advanceTimersByTimeAsync(5000)
      await flushPromises()
      expect(wrapper.vm.phase).toBe('success')
      expect(h.app.callFunction).not.toHaveBeenCalled()
      expect(rawFetch.mock.calls.map(([u, init]) => [u, init.method, init.headers.authorization])).toEqual([
        ['https://api.yunle.fun/v1/payments/wechat/writer-selection', 'POST', 'Bearer pay-jwt'],
        ['https://api.yunle.fun/v1/payments/wechat/orders', 'POST', 'Bearer pay-jwt'],
        [`https://api.yunle.fun/v1/payments/wechat/orders/${outTradeNo}`, 'GET', 'Bearer pay-jwt'],
      ])
      wrapper.unmount()
    }
    finally {
      vi.restoreAllMocks()
      if (oldLocks)
        Object.defineProperty(navigator, 'locks', oldLocks)
      else Reflect.deleteProperty(navigator, 'locks')
    }
  })
})
