import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  disableCaching: vi.fn(),
  requireAccessToken: vi.fn(),
  fetchAppsPlatform: vi.fn(),
}))

vi.stubGlobal('defineEventHandler', (handler: (event: unknown) => unknown) => handler)
vi.stubGlobal('createError', (input: { statusCode: number, message?: string, cause?: unknown }) =>
  Object.assign(new Error(input.message), input))
vi.stubGlobal('disableSessionResponseCaching', h.disableCaching)
vi.stubGlobal('requireAppsPlatformAccessToken', h.requireAccessToken)
vi.stubGlobal('fetchAppsPlatform', h.fetchAppsPlatform)

const { default: accountAccessHandler } = await import('../../server/api/account/access.get')

describe('account access same-origin proxy', () => {
  beforeEach(() => {
    h.disableCaching.mockReset()
    h.requireAccessToken.mockReset().mockResolvedValue('viewer-access-token')
    h.fetchAppsPlatform.mockReset()
  })

  it('disables response caching and forwards the bearer token to main-api /v1/account/access', async () => {
    h.fetchAppsPlatform.mockResolvedValue({ state: 'active', restricted: false })

    const event = {} as never
    await expect(accountAccessHandler(event)).resolves.toEqual({
      state: 'active',
      restricted: false,
    })

    expect(h.disableCaching).toHaveBeenCalledWith(event)
    expect(h.requireAccessToken).toHaveBeenCalledWith(event)
    expect(h.fetchAppsPlatform).toHaveBeenCalledWith(
      event,
      '/v1/account/access',
      'viewer-access-token',
    )
  })

  it('passes through 401/403 client status codes unchanged', async () => {
    const unauthorized = Object.assign(new Error('请先登录'), { statusCode: 401 })
    h.fetchAppsPlatform.mockRejectedValueOnce(unauthorized)

    await expect(accountAccessHandler({} as never)).rejects.toBe(unauthorized)

    const forbidden = Object.assign(new Error('forbidden'), { statusCode: 403 })
    h.fetchAppsPlatform.mockRejectedValueOnce(forbidden)

    await expect(accountAccessHandler({} as never)).rejects.toBe(forbidden)
  })

  it('normalizes 5xx or unexpected upstream failures to 503 账号状态服务暂不可用', async () => {
    h.fetchAppsPlatform.mockRejectedValueOnce(
      Object.assign(new Error('云乐坊应用服务暂时不可用'), { statusCode: 502 }),
    )

    await expect(accountAccessHandler({} as never)).rejects.toMatchObject({
      statusCode: 503,
      message: '账号状态服务暂不可用',
    })

    h.fetchAppsPlatform.mockRejectedValueOnce(new Error('ECONNRESET'))

    await expect(accountAccessHandler({} as never)).rejects.toMatchObject({
      statusCode: 503,
      message: '账号状态服务暂不可用',
    })
  })
})
