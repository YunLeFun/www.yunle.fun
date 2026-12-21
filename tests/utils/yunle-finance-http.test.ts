import { afterEach, describe, expect, it, vi } from 'vitest'
import { callYunleRestTransport, FinanceHttpError, resolveFinanceOrigin } from '~/utils/yunle-finance-http'

describe('callYunleRestTransport', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  it('calls Guangzhou REST HTTP with Authorization Bearer token, timeout, retry=0, and preserves payloads', async () => {
    const httpFetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, _data: { userId: 'u1' } })
      .mockResolvedValueOnce({ ok: true, status: 200, _data: { ok: false, code: 'already_signed_in' } })
      .mockResolvedValueOnce({ ok: true, status: 200, _data: { rejected: true, reason: 'restricted' } })

    const deps = {
      origin: 'https://api.yunle.fun/',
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

    await expect(callYunleRestTransport('/v1/account/me', deps)).resolves.toEqual({ userId: 'u1' })
    await expect(callYunleRestTransport('/v1/account/signin', deps, { method: 'POST', requiresAuth: true })).resolves.toEqual({
      ok: false,
      code: 'already_signed_in',
    })
    await expect(callYunleRestTransport('/v1/account/deletion', deps, { method: 'POST', requiresAuth: true })).resolves.toEqual({
      rejected: true,
      reason: 'restricted',
    })

    expect(httpFetch).toHaveBeenNthCalledWith(1, 'https://api.yunle.fun/v1/account/me', {
      method: 'GET',
      headers: {
        authorization: 'Bearer cb-jwt-token',
      },
      ignoreResponseError: true,
      signal: expect.any(AbortSignal),
      redirect: 'error',
      credentials: 'omit',
      retry: 0,
    })
    expect(httpFetch).toHaveBeenNthCalledWith(2, 'https://api.yunle.fun/v1/account/signin', {
      method: 'POST',
      headers: {
        authorization: 'Bearer cb-jwt-token',
      },
      ignoreResponseError: true,
      signal: expect.any(AbortSignal),
      redirect: 'error',
      credentials: 'omit',
      retry: 0,
    })
  })

  it('omits Authorization header for anonymous sessions on public reads', async () => {
    const httpFetch = vi.fn().mockResolvedValue({ ok: true, status: 200, _data: { leaders: [] } })

    const result = await callYunleRestTransport(
      '/v1/billing/tips/leaderboard',
      {
        origin: 'https://api.yunle.fun',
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
    expect(httpFetch).toHaveBeenCalledWith('https://api.yunle.fun/v1/billing/tips/leaderboard', {
      method: 'GET',
      headers: {},
      ignoreResponseError: true,
      signal: expect.any(AbortSignal),
      redirect: 'error',
      credentials: 'omit',
      retry: 0,
    })
  })

  it('rejects unauthenticated or anonymous sessions on requiresAuth HTTP calls', async () => {
    const httpFetch = vi.fn()

    let caught: unknown
    try {
      await callYunleRestTransport(
        '/v1/billing/coins/deductions',
        {
          origin: 'https://api.yunle.fun',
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
        { method: 'POST', requiresAuth: true },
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
  })

  it('throws FinanceHttpError on non-2xx HTTP responses and exposes payload data', async () => {
    const httpFetch = vi.fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        _data: { error: '请先登录', code: 'unauthorized' },
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 409,
        _data: { ok: false, code: 'acquisition_account_changed', error: '登录账号已变化', statusCode: 409, retryable: false },
      })

    const deps = {
      origin: 'https://api.yunle.fun',
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { access_token: 'expired-jwt' } },
        }),
      },
      httpFetch,
    }

    await expect(callYunleRestTransport('/v1/billing/orders', deps, { requiresAuth: true })).rejects.toMatchObject({
      name: 'FinanceHttpError',
      message: '请先登录',
      httpStatus: 401,
      code: 'unauthorized',
    })

    await expect(callYunleRestTransport('/v1/account/acquisitions', deps, { method: 'POST', requiresAuth: true })).rejects.toMatchObject({
      name: 'FinanceHttpError',
      httpStatus: 409,
      code: 'acquisition_account_changed',
      data: { ok: false, code: 'acquisition_account_changed', error: '登录账号已变化', statusCode: 409, retryable: false },
    })
  })

  it('throws 503 FinanceHttpError when auth.getSession is unavailable', async () => {
    await expect(callYunleRestTransport(
      '/v1/account/me',
      { origin: 'https://api.yunle.fun', auth: null },
    )).rejects.toMatchObject({
      name: 'FinanceHttpError',
      httpStatus: 503,
      code: 'finance_unavailable',
    })
  })

  it('propagates transient getSession errors instead of treating them as signed-out', async () => {
    const httpFetch = vi.fn()

    await expect(callYunleRestTransport(
      '/v1/billing/tips/apps/ai-sfc',
      {
        origin: 'https://api.yunle.fun',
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

    await expect(callYunleRestTransport(
      '/v1/billing/tips/leaderboard',
      {
        origin: 'https://api.yunle.fun',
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

  it('filters undefined query params and handles restrictionResponse=v1 errors', async () => {
    const httpFetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, _data: { items: [], nextSkip: null } })
      .mockResolvedValueOnce({ ok: true, status: 200, _data: { reward: 2 } })
      .mockResolvedValueOnce({ ok: false, status: 403, _data: { error: '测试账号暂不支持此功能', code: 'synthetic_action_forbidden' } })

    const deps = {
      origin: 'https://api.yunle.fun/',
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { access_token: 'rest-jwt', user: { is_anonymous: false } } },
        }),
      },
      httpFetch,
    }

    await expect(callYunleRestTransport('/v1/billing/orders', deps, {
      method: 'GET',
      query: { skip: 0, limit: 10, cursor: undefined },
      requiresAuth: true,
    })).resolves.toEqual({ items: [], nextSkip: null })
    expect(httpFetch).toHaveBeenNthCalledWith(1, 'https://api.yunle.fun/v1/billing/orders', {
      method: 'GET',
      headers: { authorization: 'Bearer rest-jwt' },
      query: { skip: 0, limit: 10 },
      ignoreResponseError: true,
      signal: expect.any(AbortSignal),
      redirect: 'error',
      credentials: 'omit',
      retry: 0,
    })

    await expect(callYunleRestTransport('/v1/account/signin', deps, {
      method: 'POST',
      query: { restrictionResponse: 'v1' },
      body: { extra: 1 },
      requiresAuth: true,
    })).resolves.toEqual({ reward: 2 })
    expect(httpFetch).toHaveBeenNthCalledWith(2, 'https://api.yunle.fun/v1/account/signin', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'authorization': 'Bearer rest-jwt' },
      query: { restrictionResponse: 'v1' },
      body: { extra: 1 },
      ignoreResponseError: true,
      signal: expect.any(AbortSignal),
      redirect: 'error',
      credentials: 'omit',
      retry: 0,
    })

    await expect(callYunleRestTransport('/v1/account/signin', deps, {
      method: 'POST',
      requiresAuth: true,
    })).rejects.toMatchObject({
      name: 'FinanceHttpError',
      httpStatus: 403,
      code: 'synthetic_action_forbidden',
      data: { error: '测试账号暂不支持此功能', code: 'synthetic_action_forbidden' },
    })
  })

  it('uses explicit bearerToken directly for Step-Up calls without invoking auth.getSession', async () => {
    const httpFetch = vi.fn().mockResolvedValue({ ok: true, status: 200, _data: { status: 'pending' } })
    const getSession = vi.fn()

    await expect(callYunleRestTransport(
      '/v1/account/deletion',
      { origin: 'https://api.yunle.fun', auth: { getSession }, httpFetch },
      { method: 'POST', requiresAuth: true, bearerToken: 'step-up-token' },
    )).resolves.toEqual({ status: 'pending' })

    expect(getSession).not.toHaveBeenCalled()
    expect(httpFetch).toHaveBeenCalledWith('https://api.yunle.fun/v1/account/deletion', {
      method: 'POST',
      headers: { authorization: 'Bearer step-up-token' },
      ignoreResponseError: true,
      signal: expect.any(AbortSignal),
      redirect: 'error',
      credentials: 'omit',
      retry: 0,
    })
  })

  it('aborts stalled $fetch.raw requests with TimeoutError after 15000ms using AbortSignal', async () => {
    vi.useFakeTimers()
    const stalledFetch = vi.fn((_url: string | URL | Request, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        reject(init.signal?.reason)
      }, { once: true })
    }))
    vi.stubGlobal('fetch', stalledFetch)

    const pending = callYunleRestTransport(
      '/v1/account/access',
      {
        origin: 'https://api.yunle.fun',
        auth: {
          getSession: vi.fn().mockResolvedValue({
            data: { session: { access_token: 'rest-jwt' } },
          }),
        },
      },
      { requiresAuth: true },
    )

    const expectation = expect(pending).rejects.toMatchObject({ name: 'TimeoutError' })
    await vi.advanceTimersByTimeAsync(15_000)
    await expectation
    expect(stalledFetch).toHaveBeenCalledTimes(1)
  })
})

it.each([
  ['GET', '/v1/account/me', 'balance'],
  ['GET', '/v1/account/signin/status', 'status'],
  ['GET', '/v1/account/signin/history', 'history'],
  ['GET', '/v1/billing/rewards', 'rewards'],
  ['POST', '/v1/account/signin', 'claim'],
] as const)('recovers %s %s when direct access fails', async (method, path, action) => {
  const httpFetch = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce({ ok: true, status: 200, _data: { recovered: true } })
  const deps = { origin: 'https://api.yunle.fun', httpFetch }
  await expect(callYunleRestTransport(path, deps, { method, requiresAuth: true, bearerToken: 'test' })).resolves.toEqual({ recovered: true })
  expect(httpFetch).toHaveBeenLastCalledWith(`/api/account/rewards/${action}`, expect.objectContaining({
    method,
    credentials: 'omit',
    redirect: 'error',
    headers: { authorization: 'Bearer test' },
  }))
})
