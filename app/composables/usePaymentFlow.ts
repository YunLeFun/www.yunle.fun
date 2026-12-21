import type {
  CreateOrderResult,
  PaymentPhase,
  PayType,
  QueryOrderResult,
} from '~/types/payment'
import type { CheckoutIntent } from '~/utils/wechat-checkout-intent'
import { checkoutIntent, finishCheckoutIntent } from '~/utils/wechat-checkout-intent'

const RE_MOBILE = /android|iphone|ipad|ipod|mobile/i
const POLLING_INTERVAL_MS = 5000
const POLLING_MAX_ATTEMPTS = 60 // 5 分钟

/** 微信 JSSDK 全局对象 */
declare const WeixinJSBridge: undefined | {
  invoke: (
    api: string,
    params: Record<string, string>,
    callback: (res: { err_msg: string }) => void,
  ) => void
}

/**
 * 检测当前支付环境
 * - 微信内浏览器 -> jsapi
 * - 移动端非微信且开启 H5 支付 -> h5
 * - 其他环境 -> native（扫码）
 */
export function detectPayType(): PayType {
  if (import.meta.server)
    return 'native'
  const ua = navigator.userAgent.toLowerCase()
  const isWechat = ua.includes('micromessenger')
  const isMobile = RE_MOBILE.test(ua)

  if (isWechat)
    return 'jsapi'
  if (isMobile) {
    const { enableH5Pay } = useRuntimeConfig().public
    if (enableH5Pay)
      return 'h5'
  }
  return 'native'
}

/** 格式化金额（分 -> 元） */
export function formatPrice(amountInCents: number): string {
  return `¥${(amountInCents / 100).toFixed(2)}`
}

/** 中断支付的持久化快照（H5 跳转后恢复轮询用） */
export interface PaymentFlowSnapshot {
  outTradeNo: string
  payType: PayType
  startedAt: number
  /** 业务自定义恢复字段（如套餐/云币包标识），由各业务流自行解释 */
  meta?: Record<string, unknown>
  awaitingPrepay?: boolean
  intent?: Pick<CheckoutIntent, 'key' | 'requestId'>
}

export interface UsePaymentFlowOptions {
  /** sessionStorage 持久化键，不同业务流必须用不同 key 以免快照串台 */
  pendingKey: string
  /** 支付成功后的状态同步；完成后才向用户展示成功 */
  onPaid?: () => unknown | Promise<unknown>
}

/**
 * 支付流程核心（与具体业务解耦）。
 *
 * 封装「下单 -> native 扫码 / h5 跳转 / jsapi 调起 -> 轮询确认 -> 成功/失败」整条状态机，
 * 以及中断恢复。会员订阅、云币充值等业务复用同一份逻辑，只需传入各自的下单 data 与恢复 meta。
 */
export function usePaymentFlow(options: UsePaymentFlowOptions) {
  const auth = useYunleAuthClient()
  const callRest = useYunleRest()
  const routingEnabled = useRuntimeConfig().public.enableWechatCheckoutRouting === true
  let createEpoch = 0
  let activeIntent: Pick<CheckoutIntent, 'key' | 'requestId'> | null = null

  const phase = ref<PaymentPhase>('confirm')
  const loading = ref(false)
  const currentOrder = ref<CreateOrderResult | null>(null)
  const errorMessage = ref('')

  let pollEpoch = 0
  let pollTimer: ReturnType<typeof setInterval> | null = null

  function readPending(): PaymentFlowSnapshot | null {
    if (import.meta.server || typeof sessionStorage === 'undefined')
      return null
    try {
      const raw = sessionStorage.getItem(options.pendingKey)
      return raw ? (JSON.parse(raw) as PaymentFlowSnapshot) : null
    }
    catch {
      return null
    }
  }

  function writePending(snapshot: PaymentFlowSnapshot | null) {
    if (import.meta.server || typeof sessionStorage === 'undefined')
      return
    try {
      if (snapshot)
        sessionStorage.setItem(options.pendingKey, JSON.stringify(snapshot))
      else
        sessionStorage.removeItem(options.pendingKey)
    }
    catch {
      // ignore
    }
  }

  /** 切换购买选项时保留待支付记录，停止旧订单对弹窗的更新。 */
  function prepareConfirm() {
    stopPolling()
    createEpoch++
    loading.value = false
    phase.value = 'confirm'
    currentOrder.value = null
    errorMessage.value = ''
  }

  /**
   * 下单并发起支付。
   *
   * @param orderData 透传给 wxpay-order createOrder 的业务字段（orderType / appId / 套餐等）
   * @param meta 中断恢复时需要还原的业务展示字段
   */
  async function createPayment(
    orderData: Record<string, unknown>,
    meta?: Record<string, unknown>,
  ) {
    if (loading.value)
      return
    if (import.meta.server) {
      errorMessage.value = '支付服务暂不可用，请刷新页面后重试'
      phase.value = 'fail'
      return
    }

    // 关键：下单前确认存在有效登录会话（getSession 会在 access token 临期时经服务端刷新）。
    // 会话失效时直接拦截并提示重新登录，绝不带着匿名身份继续支付。
    stopPolling()
    const epoch = ++createEpoch
    loading.value = true
    let uid: string | undefined
    try {
      const { data: sessionData } = await auth.getSession()
      if (epoch !== createEpoch)
        return
      uid = sessionData?.session?.user?.id || useState<{ id?: string } | null>('auth_user', () => null).value?.id
      if (!sessionData?.session?.access_token) {
        loading.value = false
        errorMessage.value = '登录状态已失效，请重新登录后再支付'
        phase.value = 'fail'
        return
      }
    }
    catch {
      if (epoch !== createEpoch)
        return
      loading.value = false
      errorMessage.value = '登录状态校验失败，请重新登录后再支付'
      phase.value = 'fail'
      return
    }

    errorMessage.value = ''
    let payType = detectPayType()
    let intent: CheckoutIntent | null = null

    try {
      if (!uid)
        throw new Error('无法确认当前支付账号，请重新登录')
      intent = await checkoutIntent(options.pendingKey, uid, orderData, payType, routingEnabled, async (requestId) => {
        return await callRest<{ writer?: unknown, outTradeNo?: unknown }>(
          '/v1/payments/wechat/writer-selection',
          { method: 'POST', body: { ...orderData, payType, requestId }, requiresAuth: true },
        )
      })
      if (epoch !== createEpoch)
        return
      activeIntent = intent && { key: intent.key, requestId: intent.requestId }
      payType = intent?.payType ?? payType
      if (intent?.writer === 'guangzhou' && intent.outTradeNo) {
        writePending({ outTradeNo: intent.outTradeNo, payType, startedAt: Date.now(), meta, intent: { key: intent.key, requestId: intent.requestId }, awaitingPrepay: true })
      }
      const result = await callRest<CreateOrderResult & {
        status?: string
        synthetic?: boolean
      }>(
        '/v1/payments/wechat/orders',
        {
          method: 'POST',
          body: {
            ...orderData,
            payType,
            ...(intent?.writer === 'guangzhou'
              ? { requestId: intent.requestId, expectedOrder: intent.outTradeNo }
              : {}),
          },
          requiresAuth: true,
        },
      )

      if (epoch !== createEpoch)
        return
      currentOrder.value = result

      if (result.synthetic === true && result.status === 'synthetic') {
        finishCheckoutIntent(activeIntent)
        phase.value = 'success'
        writePending(null)
        return
      }

      if (intent?.writer === 'guangzhou' && result.status === 'failed') {
        finishCheckoutIntent(intent)
        stopPolling()
        writePending(null)
        phase.value = 'fail'
        errorMessage.value = '渠道已拒绝本次下单，可重新发起支付'
        return
      }
      if (intent?.writer === 'guangzhou' && result.status === 'pending')
        throw new Error('原订单的支付参数仍在确认。请稍后重试同一笔订单。')
      phase.value = 'paying'
      writePending({ outTradeNo: result.outTradeNo, payType, startedAt: Date.now(), meta, intent: activeIntent ?? undefined })
      if (intent?.writer === 'guangzhou' && (result.status === 'paid' || result.status === 'refunded')) {
        startPolling(result.outTradeNo)
        return
      }

      if (payType === 'native') {
        startPolling(result.outTradeNo)
      }
      else if (payType === 'h5') {
        if (result.h5Url) {
          startPolling(result.outTradeNo)
          window.location.href = result.h5Url
        }
        else {
          throw new Error('未获取到 H5 支付链接')
        }
      }
      else if (payType === 'jsapi') {
        if (result.jsapiParams)
          invokeJsapi(result.jsapiParams, result.outTradeNo)
        else
          throw new Error('未获取到 JSAPI 支付参数')
      }
    }
    catch (err) {
      if (epoch !== createEpoch)
        return
      console.error('创建订单失败:', err)
      errorMessage.value = err instanceof Error ? err.message : '创建订单失败，请稍后重试'
      phase.value = 'fail'
      if (intent?.writer === 'guangzhou' && intent.outTradeNo)
        startPolling(intent.outTradeNo)
      else
        writePending(null)
    }
    finally {
      if (epoch === createEpoch)
        loading.value = false
    }
  }

  /** JSAPI 调起微信支付 */
  function invokeJsapi(params: NonNullable<CreateOrderResult['jsapiParams']>, outTradeNo: string) {
    if (typeof WeixinJSBridge === 'undefined') {
      errorMessage.value = '请在微信浏览器中使用 JSAPI 支付'
      phase.value = 'fail'
      writePending(null)
      return
    }

    const epoch = createEpoch
    WeixinJSBridge.invoke(
      'getBrandWCPayRequest',
      {
        appId: params.appId,
        timeStamp: params.timeStamp,
        nonceStr: params.nonceStr,
        package: params.package,
        signType: params.signType,
        paySign: params.paySign,
      },
      (res: { err_msg: string }) => {
        if (epoch !== createEpoch)
          return
        if (res.err_msg === 'get_brand_wcpay_request:ok') {
          startPolling(outTradeNo)
        }
        else if (res.err_msg === 'get_brand_wcpay_request:cancel') {
          errorMessage.value = '支付已取消'
          phase.value = 'fail'
          writePending(null)
        }
        else {
          phase.value = 'paying'
          startPolling(outTradeNo)
        }
      },
    )
  }

  /** 轮询订单状态 */
  function startPolling(outTradeNo: string) {
    if (import.meta.server)
      return
    stopPolling()

    const epoch = pollEpoch
    const pollingIntent = activeIntent
    let attempts = 0
    let inFlight = false
    pollTimer = setInterval(async () => {
      if (inFlight)
        return
      attempts++
      if (attempts > POLLING_MAX_ATTEMPTS) {
        stopPolling()
        errorMessage.value = '支付状态未确认，请刷新页面或查看微信支付记录'
        phase.value = 'fail'
        writePending(null)
        return
      }

      inFlight = true
      try {
        const result = await callRest<QueryOrderResult>(
          `/v1/payments/wechat/orders/${encodeURIComponent(outTradeNo)}`,
          { method: 'GET', requiresAuth: true },
        )
        if (epoch !== pollEpoch)
          return
        if (result.status === 'paid') {
          try {
            await options.onPaid?.()
            if (epoch !== pollEpoch)
              return
            stopPolling()
            phase.value = 'success'
            finishCheckoutIntent(pollingIntent)
            writePending(null)
          }
          catch (err) {
            console.warn('支付已确认，刷新账户状态失败，将继续重试:', err)
          }
        }
        else if (['failed', 'closed', 'refunded'].includes(result.status)) {
          finishCheckoutIntent(pollingIntent)
          stopPolling()
          errorMessage.value = result.status === 'closed' ? '支付已关闭' : result.status === 'refunded' ? '订单已退款' : '支付失败'
          phase.value = 'fail'
          writePending(null)
        }
      }
      catch (err) {
        console.warn('查询订单状态失败:', err)
      }
      finally {
        inFlight = false
      }
    }, POLLING_INTERVAL_MS)
  }

  function stopPolling() {
    pollEpoch++
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
  }

  /** 完整复位（关闭弹窗时调用） */
  function reset() {
    createEpoch++
    stopPolling()
    phase.value = 'confirm'
    currentOrder.value = null
    errorMessage.value = ''
    loading.value = false
    writePending(null)
  }

  /**
   * 恢复中断的支付（H5 跳转回来后调用）。
   * @returns 命中则返回快照 meta，否则 null
   */
  function resume(): Record<string, unknown> | null {
    const snapshot = readPending()
    if (!snapshot)
      return null
    if (Date.now() - snapshot.startedAt > POLLING_INTERVAL_MS * POLLING_MAX_ATTEMPTS) {
      writePending(null)
      return null
    }
    activeIntent = snapshot.intent ?? null
    currentOrder.value = { outTradeNo: snapshot.outTradeNo, payType: snapshot.payType }
    phase.value = snapshot.awaitingPrepay ? 'fail' : 'paying'
    if (snapshot.awaitingPrepay)
      errorMessage.value = '原订单仍在确认，请稍后重试同一笔订单'
    startPolling(snapshot.outTradeNo)
    return snapshot.meta ?? {}
  }

  onUnmounted(() => {
    createEpoch++
    stopPolling()
  })

  return {
    phase,
    loading,
    currentOrder,
    errorMessage,
    prepareConfirm,
    createPayment,
    stopPolling,
    reset,
    resume,
  }
}
