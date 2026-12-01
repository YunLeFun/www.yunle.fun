import { afterEach, describe, expect, it, vi } from 'vitest'
import resolver from '../../cloudfunctions/shortlink-resolve/index.js'
import stats from '../../cloudfunctions/shortlink-stat/index.js'

const base = 'https://shortlinks-api.yunle.fun'
const rule = { found: true, enabled: true, expireAt: 0, redirectType: 301, target: 'https://example.org/' }

describe('短链旧 HTTP 与 SDK 入口', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('保留 SDK 和 HTTP 解析投影及 query 优先级', async () => {
    const fetch = vi.fn(async () => Response.json({ ...rule, privateField: 'private' }))
    vi.stubGlobal('fetch', fetch)
    expect(await resolver.main({ host: ' U.YUNLE.FUN ', slug: 'A' })).toEqual(rule)
    const http = await resolver.main({ httpMethod: 'POST', queryStringParameters: { slug: 'A' }, body: JSON.stringify({ host: 'u.yunle.fun', slug: 'ignored' }) })
    expect(http.statusCode).toBe(200)
    expect(JSON.parse(http.body)).toEqual(rule)
    for (const [url, init] of fetch.mock.calls) {
      expect(url).toBe(`${base}/shortlink-resolve`)
      expect(JSON.parse(init.body)).toEqual({ host: 'u.yunle.fun', slug: 'a' })
    }
  })

  it('仅 SDK 读取累计值，HTTP 和 SDK 点击各自只上报一次', async () => {
    const token = 'test-only-token'.repeat(3)
    vi.stubEnv('SHORTLINK_STATS_SECRET', token)
    const fetch = vi.fn(async url => Response.json(url.endsWith('/clicks') ? { clicks: 17 } : { ok: true, created: true }))
    vi.stubGlobal('fetch', fetch)
    const payload = { domain: 'u.yunle.fun', slug: 'a', ts: 123, referer: 'private' }
    expect(await stats.main({ ...payload, action: 'getClicks' })).toEqual({ clicks: 17 })
    expect(await stats.main(payload)).toEqual({ ok: true, created: true })
    const http = await stats.main({ httpMethod: 'POST', body: JSON.stringify({ ...payload, action: 'getClicks' }) })
    expect(JSON.parse(http.body)).toEqual({ ok: true, created: true })
    expect(fetch).toHaveBeenCalledTimes(3)
    const [[url, init], ...writes] = fetch.mock.calls
    expect(url).toBe(`${base}/v1/shortlinks/clicks`)
    expect(init.headers.Authorization).toBe(`Bearer ${token}`)
    for (const [path, options] of writes) {
      expect(path).toBe(`${base}/shortlink-stat`)
      expect(options.headers.Authorization).toBeUndefined()
      expect(JSON.parse(options.body)).toEqual({ host: 'u.yunle.fun', slug: 'a', ts: 123 })
    }
  })

  it('预检和空报告在本地处理，失败的点击返回旧契约且只请求一次', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetch = vi.fn(async () => new Response('', { status: 503 }))
    vi.stubGlobal('fetch', fetch)
    expect((await stats.main({ httpMethod: 'OPTIONS' })).statusCode).toBe(204)
    expect(await stats.main({})).toEqual({ ok: false, reason: 'missing host/slug' })
    expect((await resolver.main({ httpMethod: 'POST', body: 'bad' })).statusCode).toBe(400)
    expect(await stats.main({ host: 'u.yunle.fun', slug: 'a' })).toEqual({ ok: false })
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
