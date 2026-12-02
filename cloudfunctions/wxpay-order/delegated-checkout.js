'use strict'

const { createHash } = require('node:crypto')
const { isIP } = require('node:net')
const process = require('node:process')

const REQUEST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const GUANGZHOU_ORDER = /^YGZ[0-9a-f]{29}$/
const STATUS = new Set(['pending', 'paid', 'closed', 'failed', 'refunded'])

function checkoutConfig() {
  const raw = process.env.WX_DELEGATED_CHECKOUT_URL
  const token = process.env.WX_DELEGATED_CHECKOUT_TOKEN
  if (!raw || typeof token !== 'string' || !/^[\x21-\x7E]{32,256}$/.test(token))
    throw new Error('广州订单服务暂不可用，请稍后重试')
  const url = new URL(raw)
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash
    || url.pathname !== '/internal/payments/wechat/checkout') {
    throw new Error('广州订单服务地址未配置')
  }
  return { url, token }
}

function trustedClientIp(app) {
  try {
    const ip = app.auth().getClientIP?.()
    return typeof ip === 'string' && isIP(ip) && !['0.0.0.0', '::', '::1'].includes(ip) && !ip.startsWith('127.') ? ip : ''
  }
  catch {
    return ''
  }
}

function canCreate(uid, payType, clientIp) {
  return (payType === 'native' || (payType === 'h5' && Boolean(clientIp)))
    && (process.env.WX_DELEGATED_CHECKOUT_UIDS || '').split(',').some(entry => entry.trim() === uid)
}

function delegatedOrderNo(uid, requestId) {
  if (typeof requestId !== 'string' || !REQUEST_ID.test(requestId))
    throw new Error('无效的支付请求编号')
  return `YGZ${createHash('sha256').update(JSON.stringify(['wechat-checkout-v1', uid, requestId])).digest('hex').slice(0, 29)}`
}

async function delegatedCheckout(body) {
  const { url, token } = checkoutConfig()
  const response = await fetch(url, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
    headers: { 'content-type': 'application/json', 'authorization': `Bearer ${token}` },
    body: JSON.stringify(body),
  }).catch(() => { throw new Error('广州订单状态暂未确认，请重试同一笔订单') })

  if (body.action === 'queryOrder' && response.status === 404)
    throw new Error('订单不存在')
  const data = await response.json().catch(() => null)
  if (body.action === 'queryOrder') {
    if (response.status === 200 && data) {
      const { status, paidAt, transactionId } = data
      if (STATUS.has(status) && (transactionId === null || typeof transactionId === 'string')
        && (paidAt === null || Number.isSafeInteger(paidAt))) {
        return { status, paidAt, transactionId }
      }
    }
  }
  else if ([200, 202, 422].includes(response.status)) {
    if (data?.outTradeNo === delegatedOrderNo(body.uid, body.requestId)) {
      const { outTradeNo } = data
      if (response.status === 202 && ['pending', 'paid', 'refunded'].includes(data.status))
        return { outTradeNo, payType: body.product.payType, status: data.status }
      if (response.status === 422 && data.status === 'failed')
        return { outTradeNo, payType: body.product.payType, status: 'failed' }
      if (response.status === 200 && data.payType === body.product.payType) {
        if (data.payType === 'native' && typeof data.codeUrl === 'string' && data.codeUrl.startsWith('weixin://wxpay/'))
          return { outTradeNo, payType: 'native', codeUrl: data.codeUrl }
        if (data.payType === 'h5' && typeof data.h5Url === 'string' && new URL(data.h5Url).protocol === 'https:')
          return { outTradeNo, payType: 'h5', h5Url: data.h5Url }
      }
    }
  }
  throw new Error('广州订单状态暂未确认，请重试同一笔订单')
}

function createDelegatedOrder(uid, requestId, expectedOrder, plan, clientIp) {
  if (expectedOrder !== delegatedOrderNo(uid, requestId) || !canCreate(uid, plan.payType, clientIp))
    throw new Error('此次广州支付暂不可用，请稍后重试同一订单')
  const { orderType, appId, level, billingCycle, packId, coinAmount } = plan.orderFields
  const product = { orderType, appId, payType: plan.payType }
  if (orderType === 'membership')
    Object.assign(product, { level, billingCycle })
  else if (packId !== 'custom')
    product.packId = packId
  else
    product.coin = coinAmount
  return delegatedCheckout({ action: 'createOrder', uid, requestId, product, ...(plan.payType === 'h5' ? { clientIp } : {}) })
}

module.exports = { GUANGZHOU_ORDER, canCreate, checkoutConfig, createDelegatedOrder, delegatedCheckout, delegatedOrderNo, trustedClientIp }
