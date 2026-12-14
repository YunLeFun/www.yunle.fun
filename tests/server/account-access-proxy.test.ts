import { createError as h3CreateError } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  disableCaching: vi.fn(),
  setResponseHeader: vi.fn(),
  getUserSession: vi.fn(),
  upstreamFetch: vi.fn(),
  runtimeConfig: {
    appsPlatformApiUrl: 'https://api.yunle.fun',
  },
}))

vi.mock('#imports', () => ({ useRuntimeConfig: () => h.runtimeConfig }))
vi.mock('#app/nuxt', () => ({ useRuntimeConfig: () => h.runtimeConfig }))
vi.stubGlobal('defineEventHandler', (handler: (event: unknown) => unknown) => handler)
vi.stubGlobal('createError', h3CreateError)
vi.stubGlobal('disableSessionResponseCaching', h.disableCaching)
vi.stubGlobal('setResponseHeader', h.setResponseHeader)
vi.stubGlobal('useRuntimeConfig', () => h.runtimeConfig)
vi.stubGlobal('getUserSession', h.getUserSession)
vi.stubGlobal('$fetch', h.upstreamFetch)

const {
  fetchAppsPlatform,
  requireAppsPlatformAccessToken,
} = await import('../../server/utils/apps-platform')

vi.stubGlobal('fetchAppsPlatform', fetchAppsPlatform)
vi.stubGlobal('requireAppsPlatformAccessToken', requireAppsPlatformAccessToken)

const { default: accountAccessHandler } = await import('../../server/api/account/access.get')

function makeEvent(headers: Record<string, string> = {}) {
  return {
    node: {
      req: { headers },
      res: {},
    },
  } as never
}

describe('account access same-origin proxy', () => {
  beforeEach(() => {
    h.disableCaching.mockReset()
    h.setResponseHeader.mockReset()
    h.getUserSession.mockReset().mockResolvedValue({
      secure: { accessToken: 'session-token-1' },
    })
    h.upstreamFetch.mockReset()
    h.runtimeConfig.appsPlatformApiUrl = 'https://api.yunle.fun'
  })

  it('forwards only allowlisted bearer authorization without raw cookies and validates payload', async () => {
    h.upstreamFetch.mockResolvedValue({
      result: { state: 'active', restricted: false, extraField: 'ignored' },
    })

    const event = makeEvent({
      cookie: 'session=secret-cookie',
      authorization: 'Bearer caller-bearer-token',
    })

    await expect(accountAccessHandler(event)).resolves.toEqual({
      state: 'active',
      restricted: false,
    })

    expect(h.disableCaching).toHaveBeenCalledWith(event)
    expect(h.setResponseHeader).toHaveBeenCalledWith(event, 'x-account-access-proxy', '1')
    expect(h.upstreamFetch).toHaveBeenCalledWith(
      'https://api.yunle.fun/v1/account/access',
      expect.objectContaining({
        method: 'GET',
        redirect: 'error',
        headers: { Authorization: 'Bearer caller-bearer-token' },
      }),
    )
    const callHeaders = h.upstreamFetch.mock.calls[0][1].headers as Record<string, string>
    expect(callHeaders.cookie).toBeUndefined()
    expect(callHeaders.Cookie).toBeUndefined()
  })

  it('returns 503 when upstream base URL is missing or invalid', async () => {
    h.runtimeConfig.appsPlatformApiUrl = ''
    await expect(accountAccessHandler(makeEvent())).rejects.toMatchObject({
      statusCode: 503,
      message: '账号状态服务未配置',
    })

    h.runtimeConfig.appsPlatformApiUrl = 'ftp://user:pass@api.yunle.fun'
    await expect(accountAccessHandler(makeEvent())).rejects.toMatchObject({
      statusCode: 503,
      message: '账号状态服务未配置',
    })
    expect(h.upstreamFetch).not.toHaveBeenCalled()
  })

  it('preserves 401, 403, and 404 with sanitized local messages', async () => {
    h.upstreamFetch.mockRejectedValueOnce(Object.assign(new Error('upstream https://secret.internal failed'), {
      statusCode: 401,
      data: { message: 'raw token expired', code: 'token_expired' },
    }))
    await expect(accountAccessHandler(makeEvent())).rejects.toMatchObject({
      statusCode: 401,
      message: '请先登录',
      data: { code: 'token_expired' },
    })

    h.upstreamFetch.mockRejectedValueOnce(Object.assign(new Error('upstream denied'), {
      statusCode: 403,
      data: { message: 'internal acl details' },
    }))
    await expect(accountAccessHandler(makeEvent())).rejects.toMatchObject({
      statusCode: 403,
      message: '无权访问账号状态',
    })

    h.upstreamFetch.mockRejectedValueOnce(Object.assign(new Error('not found'), {
      statusCode: 404,
      data: { message: 'record missing' },
    }))
    await expect(accountAccessHandler(makeEvent())).rejects.toMatchObject({
      statusCode: 404,
      message: '账号状态记录不存在',
    })
  })

  it('returns 502 for upstream 5xx, transport errors, timeouts, and HTML string responses', async () => {
    h.upstreamFetch.mockRejectedValue(Object.assign(new Error('https://internal.api/500'), { statusCode: 500 }))
    await expect(accountAccessHandler(makeEvent())).rejects.toMatchObject({
      statusCode: 502,
      message: '账号状态服务暂时不可用',
    })

    h.upstreamFetch.mockRejectedValue(new Error('ECONNRESET https://internal.api'))
    await expect(accountAccessHandler(makeEvent())).rejects.toMatchObject({
      statusCode: 502,
      message: '账号状态服务暂时不可用',
    })

    h.upstreamFetch.mockResolvedValueOnce('<html><body>bad gateway</body></html>')
    await expect(accountAccessHandler(makeEvent())).rejects.toMatchObject({
      statusCode: 502,
      message: '账号状态服务暂时不可用',
    })

    // Explicit upstream empty responses (HTTP 204 -> undefined/null/'') map to 404 per repo contract.
    for (const emptyBody of [undefined, null, '']) {
      h.upstreamFetch.mockResolvedValueOnce(emptyBody)
      await expect(accountAccessHandler(makeEvent())).rejects.toMatchObject({
        statusCode: 404,
        message: '账号状态记录不存在',
      })
    }

    h.upstreamFetch.mockResolvedValueOnce({ state: 'active' })
    await expect(accountAccessHandler(makeEvent())).rejects.toMatchObject({
      statusCode: 502,
      message: '账号状态服务暂时不可用',
    })

    h.upstreamFetch.mockRejectedValueOnce(Object.assign(new Error('upstream postgres error'), {
      statusCode: 403,
      data: { code: 'INTERNAL_PG_ERROR', reasonCode: 'db_primary_failover' },
    }))
    try {
      await accountAccessHandler(makeEvent())
      expect.unreachable('should reject with 403')
    }
    catch (err: unknown) {
      expect(err).toMatchObject({
        statusCode: 403,
        message: '无权访问账号状态',
      })
      expect((err as { data?: unknown }).data).toBeUndefined()
    }

    for (const malformedEnvelope of [
      { result: [], state: 'active', restricted: false },
      { result: null, state: 'active', restricted: false },
    ]) {
      h.upstreamFetch.mockResolvedValueOnce(malformedEnvelope)
      await expect(accountAccessHandler(makeEvent())).rejects.toMatchObject({
        statusCode: 502,
        message: '账号状态服务暂时不可用',
      })
    }

    // Uncoded upstream 400 (from unexpected upstream errors) maps to 502, never passed through as 400.
    h.upstreamFetch.mockRejectedValueOnce(Object.assign(new Error('unexpected boom'), {
      statusCode: 400,
      data: { error: 'unexpected boom' },
    }))
    await expect(accountAccessHandler(makeEvent())).rejects.toMatchObject({
      statusCode: 502,
      message: '账号状态服务暂时不可用',
    })
  })

  it('preserves upstream unconfigured 503 and converts generic 503 to 502', async () => {
    h.upstreamFetch.mockRejectedValueOnce(Object.assign(new Error('account_access_unconfigured'), {
      statusCode: 503,
      data: { code: 'account_access_unconfigured' },
    }))
    await expect(accountAccessHandler(makeEvent())).rejects.toMatchObject({
      statusCode: 503,
      message: '账号状态服务未配置',
    })

    h.upstreamFetch.mockRejectedValueOnce(Object.assign(new Error('temporary overload'), {
      statusCode: 503,
      data: { message: 'busy' },
    }))
    await expect(accountAccessHandler(makeEvent())).rejects.toMatchObject({
      statusCode: 502,
      message: '账号状态服务暂时不可用',
    })
  })

  it('strips out-of-range timestamps and untrusted appealUrl values', async () => {
    h.upstreamFetch.mockResolvedValueOnce({
      state: 'admin_banned',
      restricted: true,
      requestedAt: 1e20,
      expiresAt: 1_765_000_000_000,
      appealUrl: '//evil.example/phish',
    })
    await expect(accountAccessHandler(makeEvent())).resolves.toEqual({
      state: 'admin_banned',
      restricted: true,
      expiresAt: 1_765_000_000_000,
    })

    h.upstreamFetch.mockResolvedValueOnce({
      state: 'admin_banned',
      restricted: true,
      appealUrl: 'https://evil.example/appeal',
    })
    await expect(accountAccessHandler(makeEvent())).resolves.toEqual({
      state: 'admin_banned',
      restricted: true,
    })

    h.upstreamFetch.mockResolvedValueOnce({
      state: 'admin_banned',
      restricted: true,
      appealUrl: '/a/..//evil.example',
    })
    await expect(accountAccessHandler(makeEvent())).resolves.toEqual({
      state: 'admin_banned',
      restricted: true,
    })

    h.upstreamFetch.mockResolvedValueOnce({
      state: 'admin_banned',
      restricted: true,
      appealUrl: 'https://support.yunle.fun/appeal?case=1',
    })
    await expect(accountAccessHandler(makeEvent())).resolves.toEqual({
      state: 'admin_banned',
      restricted: true,
      appealUrl: 'https://support.yunle.fun/appeal?case=1',
    })
  })

  it('aborts a stalled upstream read after 5000ms and returns 502', async () => {
    vi.useFakeTimers()
    try {
      h.upstreamFetch.mockImplementation((_url: string, init?: { signal?: AbortSignal }) => new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(init.signal?.reason ?? new Error('aborted'))
        }, { once: true })
      }))

      const pending = accountAccessHandler(makeEvent())
      const expectation = expect(pending).rejects.toMatchObject({
        statusCode: 502,
        message: '账号状态服务暂时不可用',
      })
      await vi.advanceTimersByTimeAsync(5_000)
      await expectation
    }
    finally {
      vi.useRealTimers()
    }
  })

  it('limits upstream headers, rejects invalid bases, and masks session read failures', async () => {
    h.upstreamFetch.mockResolvedValue({ ok: true })
    await fetchAppsPlatform(makeEvent(), '/v1/apps/a', 'token', 'DELETE', {
      'Cookie': 'raw-cookie',
      'authorization': 'other',
      'If-Match': '"v2"',
      'X-Forwarded-For': 'private',
    })
    expect(h.upstreamFetch).toHaveBeenCalledExactlyOnceWith('https://api.yunle.fun/v1/apps/a', expect.objectContaining({
      method: 'DELETE',
      headers: { 'Authorization': 'Bearer token', 'If-Match': '"v2"' },
      credentials: 'omit',
      retry: 0,
      redirect: 'error',
    }))
    h.getUserSession.mockRejectedValue(new Error('internal decrypt error'))
    await expect(accountAccessHandler(makeEvent())).rejects.toMatchObject({ statusCode: 502, message: '账号状态服务暂时不可用' })
    for (const base of ['https://user:pass@example.com', 'https://example.com/?token=secret', 'https://example.com/#x', 'https:api']) {
      h.runtimeConfig.appsPlatformApiUrl = base
      await expect(fetchAppsPlatform(makeEvent(), '/v1/apps/public')).rejects.toMatchObject({ statusCode: 503 })
    }
    expect(h.upstreamFetch).toHaveBeenCalledTimes(1)
  })

  it('filters identifiers and fields by both HTTP status and account state', async () => {
    h.upstreamFetch.mockRejectedValueOnce({
      statusCode: 403,
      data: { data: { code: 'token_expired', reasonCode: 'suspended' } },
    })
    const error = await accountAccessHandler(makeEvent()).catch((e: Error) => e)
    expect(error).toMatchObject({ statusCode: 403 })
    expect(error).not.toHaveProperty('data', expect.anything())
    h.upstreamFetch.mockResolvedValueOnce({ state: 'unavailable', restricted: true, reasonCode: 'db_primary_failover' })
    await expect(accountAccessHandler(makeEvent())).rejects.toMatchObject({ statusCode: 502 })
    for (const reasonCode of ['db_primary_failover', 'policy_violation']) {
      h.upstreamFetch.mockResolvedValueOnce({
        state: 'admin_banned',
        restricted: true,
        recoverable: true,
        requestedAt: 123,
        internal: 'sensitive',
        reasonCode,
      })
      await expect(accountAccessHandler(makeEvent())).resolves.toEqual({
        state: 'admin_banned',
        restricted: true,
        ...(reasonCode === 'policy_violation' && { reasonCode }),
      })
    }
  })

  it('enforces the deadline even if a body reader ignores abort', async () => {
    vi.useFakeTimers()
    try {
      h.upstreamFetch.mockImplementation(() => new Promise(() => {}))
      const pending = expect(accountAccessHandler(makeEvent())).rejects.toMatchObject({ statusCode: 502 })
      await vi.advanceTimersByTimeAsync(5_000)
      await pending
      expect(h.upstreamFetch.mock.calls[0][1].signal.aborted).toBe(true)
      expect(vi.getTimerCount()).toBe(0)
    }
    finally {
      vi.useRealTimers()
    }
  })
})
