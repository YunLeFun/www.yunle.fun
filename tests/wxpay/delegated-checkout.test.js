import { createRequire, Module } from 'node:module'
import process from 'node:process'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeFakeDb } from '../_fixtures/wxpay.mjs'

const requestId = 'cad0132c-f352-4d45-b0d5-4e1fa51d453b'
const number = 'YGZ271362fc10ba78f97f6f37cf34f79'
const product = { orderType: 'membership', level: 'basic', billingCycle: 'month', payType: 'native' }
let main, db, clientIp, identity, classified, access, remote, wechat
const wrap = value => ({ result: value })

beforeAll(() => {
  const require = createRequire(import.meta.url)
  const path = require.resolve('../../cloudfunctions/wxpay-order/index.js')
  const prior = Module._load
  try {
    Module._load = function (id, parent, isMain) {
      if (id === '@cloudbase/node-sdk') {
        return { init: () => ({
          database: () => ({ collection: name => db.collection(name) }),
          auth: () => ({ getUserInfo: () => identity, getClientIP: () => clientIp }),
          callFunction: async () => wrap(access),
        }) }
      }
      if (id === './lib/wxpay-client' && parent?.filename === path)
        return { wxpayRequest: (...args) => wechat(...args), queryTransactionByOutTradeNo: () => { throw new Error('Unexpected Shanghai order query') } }
      return prior.call(this, id, parent, isMain)
    }
    delete require.cache[path]
    main = require(path).main
  }
  finally { Module._load = prior }
})

beforeEach(() => {
  db = makeFakeDb({ orders: [], test_identities: [] })
  identity = { uid: '旧UID-Direct.A', appId: 'wxApp', openId: 'trusted-openid' }
  classified = { _id: 'test-id', uid: identity.uid, synthetic: true, accountKind: 'fixed', status: 'ready', environment: 'test' }
  clientIp = '203.0.113.42'
  access = { restricted: false, state: 'active' }
  remote = vi.fn()
  wechat = vi.fn().mockResolvedValue({ code_url: 'weixin://wxpay/bizpayurl?test', h5_url: 'https://wx.example.test/pay' })
  vi.stubGlobal('fetch', remote)
  for (const [key, value] of Object.entries({
    ACCOUNT_API_INTERNAL_TOKEN: 'fixture-account',
    YUNLEFUN_TEST_ACCOUNT_ENVIRONMENT: 'test',
    WX_DELEGATED_CHECKOUT_URL: 'https://checkout.example.test/internal/payments/wechat/checkout',
    WX_DELEGATED_CHECKOUT_TOKEN: 'fixture-service-checkout-credential-v1',
    WX_DELEGATED_CHECKOUT_UIDS: identity.uid,
    WX_APPID: 'wxApp',
    WX_MCH_ID: '123',
    WX_SERIAL_NO: '123',
    WX_PRIVATE_KEY: 'test',
    WX_NOTIFY_URL: 'https://wx.example.test/callback',
  })) vi.stubEnv(key, value)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('wxpay-order authority selection', () => {
  it('selects without writing and forwards only trusted identity and canonical products', async () => {
    const payload = { ...product, requestId, expectedOrder: number, uid: 'forged', price: 1, amount: 1, wxOpenid: 'forged', notify_url: 'https://invalid.test', clientIp: '127.0.0.1' }
    expect(await main({ ...payload, action: 'selectOrderWriter' })).toEqual({ writer: 'guangzhou', outTradeNo: number })
    expect(remote).not.toHaveBeenCalled()
    remote.mockResolvedValue(Response.json({ outTradeNo: number, payType: 'native', codeUrl: 'weixin://wxpay/bizpayurl?fixture' }))
    const result = await main({ ...payload, action: 'createDelegatedOrder' })
    expect(result.outTradeNo).toBe(number)
    expect(remote.mock.calls[0][0].href).toBe(process.env.WX_DELEGATED_CHECKOUT_URL)
    const opt = remote.mock.calls[0][1]
    expect(opt.redirect).toBe('error')
    expect(opt.headers.authorization).toBe('Bearer fixture-service-checkout-credential-v1')
    expect(JSON.parse(opt.body)).toEqual({ action: 'createOrder', requestId, uid: identity.uid, product: { ...product, appId: 'yunle' } })
    identity.uid = 'another-account'
    vi.stubEnv('WX_DELEGATED_CHECKOUT_UIDS', identity.uid)
    await expect(main({ ...payload, action: 'createDelegatedOrder' })).rejects.toThrow()
    expect(remote).toHaveBeenCalledTimes(1)
    expect(wechat).not.toHaveBeenCalled()
    expect(db._store.orders).toEqual([])
  })

  it('keeps old clients and unsupported methods in Shanghai and trusts only the runtime H5 IP', async () => {
    expect((await main({ action: 'createOrder', ...product })).codeUrl).toContain('weixin://')
    expect(wechat).toHaveBeenCalledOnce()
    expect(await main({ action: 'selectOrderWriter', ...product, payType: 'jsapi' })).toEqual({ writer: 'shanghai' })
    remote.mockResolvedValue(Response.json({ outTradeNo: number, payType: 'h5', h5Url: 'https://wx.example.test/pay' }))
    await main({ action: 'createDelegatedOrder', ...product, payType: 'h5', requestId, expectedOrder: number, clientIp: '198.51.100.2' })
    expect(JSON.parse(remote.mock.calls[0][1].body).clientIp).toBe(clientIp)
    clientIp = ''
    expect(await main({ action: 'selectOrderWriter', ...product, payType: 'h5', clientIp: '198.51.100.2' })).toEqual({ writer: 'shanghai' })
    await expect(main({ action: 'createDelegatedOrder', ...product, payType: 'h5', requestId })).rejects.toThrow()
    await expect(main({ action: 'createDelegatedOrder', ...product, requestId: 'invalid' })).rejects.toThrow()
    expect(remote).toHaveBeenCalledTimes(1)
    identity.appId = 'different-merchant-app'
    await expect(main({ ...product, action: 'createOrder', payType: 'jsapi', wxOpenid: 'forged' })).rejects.toThrow('绑定')
    expect(db._store.orders).toHaveLength(1)
    expect(wechat).toHaveBeenCalledTimes(1)
  })

  it('keeps uncertain, rejected and previously assigned orders at the selected authority', async () => {
    const create = { action: 'createDelegatedOrder', ...product, requestId, expectedOrder: number }
    remote.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(Response.json({ status: 'pending', outTradeNo: number }, { status: 202 })).mockResolvedValueOnce(Response.json({ status: 'failed', outTradeNo: number }, { status: 422 }))
    await expect(main(create)).rejects.toThrow('重试同一笔')
    expect(await main(create)).toMatchObject({ status: 'pending', outTradeNo: number })
    expect(await main(create)).toMatchObject({ status: 'failed', outTradeNo: number })
    vi.stubEnv('WX_DELEGATED_CHECKOUT_UIDS', '')
    await expect(main(create)).rejects.toThrow()
    remote.mockResolvedValueOnce(Response.json({ status: 'paid', paidAt: 123, transactionId: 'wx' }))
    expect(await main({ action: 'queryOrder', uid: 'forged', outTradeNo: number })).toEqual({ status: 'paid', paidAt: 123, transactionId: 'wx' })
    expect(JSON.parse(remote.mock.calls.at(-1)[1].body)).toEqual({ action: 'queryOrder', uid: identity.uid, outTradeNo: number })
    remote.mockResolvedValueOnce(new Response(null, { status: 404 }))
    await expect(main({ action: 'queryOrder', outTradeNo: number })).rejects.toThrow('订单不存在')
    expect(wechat).not.toHaveBeenCalled()
    expect(db._store.orders).toEqual([])
  })

  it('checks caller status and synthetic classification on creation and Guangzhou query', async () => {
    for (const action of ['selectOrderWriter', 'createDelegatedOrder', 'queryOrder']) {
      const data = { action, ...product, requestId, outTradeNo: number }
      identity.isAnonymous = true
      await expect(main(data)).rejects.toThrow('请先登录')
      identity.isAnonymous = false
      access = { restricted: true, state: 'banned' }
      await expect(main(data)).rejects.toThrow()
      access = { restricted: false, state: 'active' }
      db = makeFakeDb({ orders: [], test_identities: [classified] })
      if (action === 'selectOrderWriter')
        expect(await main(data)).toEqual({ writer: 'shanghai' })
      else
        await expect(main(data)).rejects.toThrow()
      db = makeFakeDb({ orders: [], test_identities: [] })
    }
    expect(remote).not.toHaveBeenCalled()
    expect(wechat).not.toHaveBeenCalled()
  })
})
