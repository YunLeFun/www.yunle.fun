import { describe, expect, it, vi } from 'vitest'
import { callYunleFinanceTransport, FinanceHttpError, resolveFinanceOrigin } from '~/utils/yunle-finance-http'

describe('callYunleFinanceTransport', () => {
  it('calls Guangzhou HTTP with Authorization Bearer token, timeout, retry=0, and preserves payloads', async () => {
    const httpFetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, _data: null })
      .mockResolvedValueOnce({ ok: true, status: 200, _data: { ok: false, code: 'already_signed_in' } })
      .mockResolvedValueOnce({ ok: true, status: 200, _data: { rejected: true, reason: 'restricted' } })
    const callFunction = vi.fn()

    const deps = {
      origin: 'https://api.yunle.fun/',
      app: { callFunction },
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: {
            session: {
              access_token: 'cb-jwt-token',
              user: { user_metadata: { is_anonymous: false } },
            },
          },
        }),
      },
      httpFetch,
    }

    await expect(callYunleFinanceTransport({ action: 'getProfile' }, deps)).resolves.toBeNull()
    await expect(callYunleFinanceTransport({ action: 'claimSignIn' }, deps, { requiresAuth: true })).resolves.toEqual({
      ok: false,
      code: 'already_signed_in',
    })
    await expect(callYunleFinanceTransport({ action: 'deleteAccount' }, deps, { requiresAuth: true })).resolves.toEqual({
      rejected: true,
      reason: 'restricted',
    })

    expect(callFunction).not.toHaveBeenCalled()
    expect(httpFetch).toHaveBeenCalledWith('https://api.yunle.fun/account-api', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'authorization': 'Bearer cb-jwt-token',
      },
      body: { action: 'getProfile' },
      ignoreResponseError: true,
      timeout: 15_000,
      retry: 0,
    })
  })

  it('omits Authorization header for anonymous sessions on public reads', async () => {
    const httpFetch = vi.fn().mockResolvedValue({ ok: true, status: 200, _data: { leaders: [] } })
    const callFunction = vi.fn()

    const result = await callYunleFinanceTransport(
      { action: 'getTipLeaderboard' },
      {
        origin: 'https://api.yunle.fun',
        app: { callFunction },
        auth: {
          getSession: vi.fn().mockResolvedValue({
            data: {
              session: {
                access_token: 'anon-jwt',
                user: { is_anonymous: true },
              },
            },
          }),
        },
        httpFetch,
      },
    )

    expect(result).toEqual({ leaders: [] })
    expect(callFunction).not.toHaveBeenCalled()
    expect(httpFetch).toHaveBeenCalledWith('https://api.yunle.fun/account-api', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: { action: 'getTipLeaderboard' },
      ignoreResponseError: true,
      timeout: 15_000,
      retry: 0,
    })
  })

  it('rejects unauthenticated or anonymous sessions on requiresAuth HTTP calls', async () => {
    const httpFetch = vi.fn()
    const callFunction = vi.fn()

    let caught: unknown
    try {
      await callYunleFinanceTransport(
        { action: 'deductCoin' },
        {
          origin: 'https://api.yunle.fun',
          app: { callFunction },
          auth: {
            getSession: vi.fn().mockResolvedValue({
              data: {
                session: {
                  access_token: 'anon-jwt',
                  user: { is_anonymous: true },
                },
              },
            }),
          },
          httpFetch,
        },
        { requiresAuth: true },
      )
    }
    catch (err) {
      caught = err
    }

    expect(caught).toBeInstanceOf(FinanceHttpError)
    expect(caught).toMatchObject({
      name: 'FinanceHttpError',
      message: '请先登录',
      httpStatus: 401,
      code: 'unauthorized',
    })
    expect(httpFetch).not.toHaveBeenCalled()
    expect(callFunction).not.toHaveBeenCalled()
  })

  it('throws FinanceHttpError on non-2xx HTTP responses', async () => {
    const httpFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      _data: { error: '请先登录', code: 'unauthorized' },
    })
    const callFunction = vi.fn()

    let caught: unknown
    try {
      await callYunleFinanceTransport(
        { action: 'listOrders' },
        {
          origin: 'https://api.yunle.fun',
          app: { callFunction },
          auth: {
            getSession: vi.fn().mockResolvedValue({
              data: { session: { access_token: 'expired-jwt' } },
            }),
          },
          httpFetch,
        },
        { requiresAuth: true },
      )
    }
    catch (err) {
      caught = err
    }

    expect(caught).toBeInstanceOf(FinanceHttpError)
    expect(caught).toMatchObject({
      name: 'FinanceHttpError',
      message: '请先登录',
      httpStatus: 401,
      code: 'unauthorized',
    })
    expect(callFunction).not.toHaveBeenCalled()
  })

  it('throws 503 FinanceHttpError when auth.getSession is unavailable', async () => {
    await expect(callYunleFinanceTransport(
      { action: 'getWallet' },
      { origin: 'https://api.yunle.fun', app: null, auth: null },
    )).rejects.toMatchObject({
      name: 'FinanceHttpError',
      httpStatus: 503,
      code: 'finance_unavailable',
    })
  })

  it('propagates transient getSession errors instead of treating them as signed-out', async () => {
    const httpFetch = vi.fn()

    await expect(callYunleFinanceTransport(
      { action: 'getAppSupport', appId: 'ai-sfc' },
      {
        origin: 'https://api.yunle.fun',
        app: null,
        auth: {
          getSession: vi.fn().mockResolvedValue({
            data: { session: null },
            error: { code: 'network_error', message: 'token refresh timed out' },
          }),
        },
        httpFetch,
      },
    )).rejects.toMatchObject({
      name: 'FinanceHttpError',
      message: 'token refresh timed out',
      httpStatus: 503,
      code: 'session_check_failed',
    })

    expect(httpFetch).not.toHaveBeenCalled()
  })

  it('treats explicit signed-out error cleanly for public reads', async () => {
    const httpFetch = vi.fn().mockResolvedValue({ ok: true, status: 200, _data: { items: [] } })

    await expect(callYunleFinanceTransport(
      { action: 'getTipLeaderboard' },
      {
        origin: 'https://api.yunle.fun',
        app: null,
        auth: {
          getSession: vi.fn().mockResolvedValue({
            data: { session: null },
            error: { code: 'unauthenticated', message: 'credentials not found' },
          }),
        },
        httpFetch,
      },
    )).resolves.toEqual({ items: [] })
  })

  it('resolves runtime financeOrigin defaulting to https://api.yunle.fun when unset', () => {
    expect(resolveFinanceOrigin('')).toBe('https://api.yunle.fun')
    expect(resolveFinanceOrigin('https://staging-api.yunle.fun')).toBe('https://staging-api.yunle.fun')
  })

  it('routes wxpay-order calls to /wxpay-order and exposes response payload on FinanceHttpError.data', async () => {
    const httpFetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, _data: { reconciled: 1, paid: 1 } })
      .mockResolvedValueOnce({
        ok: false,
        status: 409,
        _data: { ok: false, code: 'acquisition_account_changed', error: '登录账号已变化', statusCode: 409, retryable: false },
      })
    const deps = {
      origin: 'https://api.yunle.fun',
      app: null,
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { access_token: 'wx-jwt', user: { is_anonymous: false } } },
        }),
      },
      httpFetch,
    }

    await expect(callYunleFinanceTransport({ action: 'reconcileOrders' }, deps, { functionName: 'wxpay-order', requiresAuth: true })).resolves.toEqual({ reconciled: 1, paid: 1 })
    expect(httpFetch).toHaveBeenCalledWith('https://api.yunle.fun/wxpay-order', expect.objectContaining({
      headers: { 'content-type': 'application/json', 'authorization': 'Bearer wx-jwt' },
      body: { action: 'reconcileOrders' },
    }))

    await expect(callYunleFinanceTransport({ action: 'recordUserAcquisition' }, deps, { requiresAuth: true })).rejects.toMatchObject({
      name: 'FinanceHttpError',
      httpStatus: 409,
      code: 'acquisition_account_changed',
      data: { ok: false, code: 'acquisition_account_changed', error: '登录账号已变化', statusCode: 409, retryable: false },
    })
  })
})
