import type { PayType } from '~/types/payment'

export interface CheckoutIntent {
  key: string
  requestId: string
  outTradeNo?: string
  writer: 'shanghai' | 'guangzhou'
  payType: PayType
}

export async function checkoutIntent(
  flow: string,
  uid: string,
  product: Record<string, unknown>,
  payType: PayType,
  enabled: boolean,
  selectWriter: (requestId: string) => Promise<{ writer?: unknown, outTradeNo?: unknown }>,
): Promise<CheckoutIntent | null> {
  // One outstanding purchase for this account, flow and product. A method change or
  // a flag rollback cannot turn a timed-out Guangzhou request into a Shanghai order.
  const key = `wxpay:intent:${JSON.stringify([flow, uid, product.orderType, product.appId, product.level ?? product.planId, product.billingCycle, product.packId, product.coin])}`
  function read(): CheckoutIntent | null {
    const raw = localStorage.getItem(key)
    if (!raw)
      return null
    const intent = JSON.parse(raw)
    if (intent.key !== key || !['guangzhou', 'shanghai'].includes(intent.writer)
      || !['native', 'h5'].includes(intent.payType) || typeof intent.requestId !== 'string'
      || (intent.writer === 'guangzhou' && !/^YGZ[0-9a-f]{29}$/.test(intent.outTradeNo))) {
      throw new Error('无法恢复原支付请求，请核对订单记录')
    }
    return intent
  }

  const existing = read()
  if (existing)
    return existing
  // Browsers without cross-tab locking continue to use the established flow.
  if (!navigator.locks)
    return null
  return navigator.locks.request(key, async () => {
    const previous = read()
    if (previous || !enabled || payType === 'jsapi')
      return previous
    const requestId = crypto.randomUUID()
    const { writer, outTradeNo } = await selectWriter(requestId)
    if (writer !== 'shanghai' && writer !== 'guangzhou')
      throw new Error('暂时无法确认订单服务，请稍后重试')
    if (writer === 'guangzhou' && (typeof outTradeNo !== 'string' || !/^YGZ[0-9a-f]{29}$/.test(outTradeNo)))
      throw new Error('暂时无法确认原订单号，请稍后重试')
    const intent: CheckoutIntent = { key, writer, payType, requestId, outTradeNo: typeof outTradeNo === 'string' ? outTradeNo : undefined }
    localStorage.setItem(key, JSON.stringify(intent))
    return intent
  })
}

export function finishCheckoutIntent(intent?: Pick<CheckoutIntent, 'key' | 'requestId'> | null) {
  if (!intent?.key.startsWith('wxpay:intent:') || typeof intent.requestId !== 'string')
    return
  const raw = localStorage.getItem(intent.key)
  if (raw && JSON.parse(raw).requestId === intent.requestId)
    localStorage.removeItem(intent.key)
}
