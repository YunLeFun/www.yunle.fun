import { createError } from 'h3'
import { beforeEach, expect, it, vi } from 'vitest'

const raw = vi.fn()
const disableCaching = vi.fn()
const config = { public: { financeOrigin: 'https://api.yunle.fun' } }
vi.mock('#imports', () => ({ useRuntimeConfig: () => config }))
vi.mock('#app/nuxt', () => ({ useRuntimeConfig: () => config }))
vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
vi.stubGlobal('createError', createError)
vi.stubGlobal('useRuntimeConfig', () => config)
vi.stubGlobal('disableSessionResponseCaching', disableCaching)
vi.stubGlobal('getRouterParam', (event: { action: string }) => event.action)
vi.stubGlobal('getHeader', (event: { authorization: string }) => event.authorization)
vi.stubGlobal('getQuery', () => ({ skip: '20', limit: '10', extra: 'ignored' }))
vi.stubGlobal('$fetch', { raw })

const { default: proxy } = await import('../../server/api/account/rewards/[action]')
function request(action = 'rewards', method = 'GET', authorization = 'Bearer test') {
  return proxy({ action, method, authorization, cookie: 'private' } as never)
}

beforeEach(() => {
  raw.mockReset()
  disableCaching.mockClear()
  config.public.financeOrigin = 'https://api.yunle.fun'
})

it('forwards only bearer and pagination with caching disabled', async () => {
  raw.mockResolvedValue({ ok: true, _data: { items: [], nextSkip: null } })
  await expect(request()).resolves.toEqual({ items: [], nextSkip: null })
  expect(disableCaching).toHaveBeenCalledOnce()
  expect(raw).toHaveBeenCalledWith('https://api.yunle.fun/v1/billing/rewards', expect.objectContaining({
    headers: { authorization: 'Bearer test' },
    query: { skip: '20', limit: '10' },
    retry: 0,
    redirect: 'error',
    credentials: 'omit',
  }))
})

it('rejects incorrect methods, missing credentials and invalid configuration locally', async () => {
  await expect(request('claim')).rejects.toMatchObject({ statusCode: 404 })
  await expect(request('status', 'GET', '')).rejects.toMatchObject({ statusCode: 401 })
  config.public.financeOrigin = 'file:///tmp'
  await expect(request()).rejects.toMatchObject({ statusCode: 503 })
  expect(raw).not.toHaveBeenCalled()
})

it('preserves explicit restrictions and hides upstream errors', async () => {
  raw.mockResolvedValueOnce({ status: 403, _data: { code: 'synthetic_action_forbidden', error: 'internal' } })
  await expect(request('claim', 'POST')).resolves.toEqual({ ok: false, code: 'synthetic_action_forbidden' })
  raw.mockResolvedValueOnce({ ok: true, _data: { error: 'internal' } })
  await expect(request()).rejects.toMatchObject({ statusCode: 502 })
  raw.mockResolvedValueOnce({ ok: true, _data: null })
  await expect(request()).rejects.toMatchObject({ statusCode: 404 })
})
