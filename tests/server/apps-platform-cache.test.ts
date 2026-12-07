import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  fetch: vi.fn(),
}))

const config = {
  appsPlatformApiUrl: 'https://api.yunle.fun',
}

vi.mock('#imports', () => ({ useRuntimeConfig: () => config }))
vi.mock('#app/nuxt', () => ({ useRuntimeConfig: () => config }))
vi.stubGlobal('$fetch', h.fetch)
vi.stubGlobal('useRuntimeConfig', () => config)

const { clearAppsPlatformCacheForTest, fetchAppsPlatformCached } = await import('../../server/utils/apps-platform')

describe('apps platform in-process SWR cache', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-06T00:00:00Z'))
    clearAppsPlatformCacheForTest()
    h.fetch.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('serves fresh cached hits without hitting upstream and deduplicates concurrent misses', async () => {
    let resolveUpstream!: (value: { items: string[] }) => void
    h.fetch.mockImplementationOnce(() => new Promise((resolve) => {
      resolveUpstream = resolve
    }))

    const first = fetchAppsPlatformCached<{ items: string[] }>({} as never, '/v1/apps/public')
    const second = fetchAppsPlatformCached<{ items: string[] }>({} as never, '/v1/apps/public')

    expect(h.fetch).toHaveBeenCalledTimes(1)
    resolveUpstream({ items: ['cook', 'play'] })

    await expect(Promise.all([first, second])).resolves.toEqual([
      { items: ['cook', 'play'] },
      { items: ['cook', 'play'] },
    ])

    await expect(fetchAppsPlatformCached<{ items: string[] }>({} as never, '/v1/apps/public')).resolves.toEqual({
      items: ['cook', 'play'],
    })
    expect(h.fetch).toHaveBeenCalledTimes(1)
  })

  it('serves stale payload immediately during SWR window and refreshes in background', async () => {
    h.fetch
      .mockResolvedValueOnce({ items: ['v1'] })
      .mockResolvedValueOnce({ items: ['v2'] })

    const waitUntilPromises: Promise<unknown>[] = []
    const event = {
      waitUntil: vi.fn((promise: Promise<unknown>) => {
        waitUntilPromises.push(promise)
      }),
    }

    await expect(
      fetchAppsPlatformCached<{ items: string[] }>(event as never, '/v1/apps/public', { freshMs: 1_000, staleMs: 5_000 }),
    ).resolves.toEqual({ items: ['v1'] })

    vi.advanceTimersByTime(1_500)

    await expect(
      fetchAppsPlatformCached<{ items: string[] }>(event as never, '/v1/apps/public', { freshMs: 1_000, staleMs: 5_000 }),
    ).resolves.toEqual({ items: ['v1'] })
    expect(h.fetch).toHaveBeenCalledTimes(2)
    expect(event.waitUntil).toHaveBeenCalledTimes(1)

    await Promise.all(waitUntilPromises)

    await expect(
      fetchAppsPlatformCached<{ items: string[] }>(event as never, '/v1/apps/public', { freshMs: 1_000, staleMs: 5_000 }),
    ).resolves.toEqual({ items: ['v2'] })
    expect(h.fetch).toHaveBeenCalledTimes(2)
  })

  it('never caches upstream failures', async () => {
    h.fetch
      .mockRejectedValueOnce(Object.assign(new Error('boom'), { statusCode: 500 }))
      .mockResolvedValueOnce({ items: ['recovered'] })

    await expect(
      fetchAppsPlatformCached<{ items: string[] }>({} as never, '/v1/apps/public'),
    ).rejects.toMatchObject({ statusCode: 502 })

    await expect(
      fetchAppsPlatformCached<{ items: string[] }>({} as never, '/v1/apps/public'),
    ).resolves.toEqual({ items: ['recovered'] })
    expect(h.fetch).toHaveBeenCalledTimes(2)
  })

  it('invalidates stale cached entry and preserves reasonCode on 404/403/410/451', async () => {
    const waitUntilPromises: Promise<unknown>[] = []
    const event = {
      waitUntil: vi.fn((promise: Promise<unknown>) => {
        waitUntilPromises.push(promise)
      }),
    }

    h.fetch
      .mockResolvedValueOnce({ app: { slug: 'cook' } })
      .mockRejectedValueOnce(Object.assign(new Error('App delisted'), {
        statusCode: 404,
        data: { code: 'APP_UNAVAILABLE', reasonCode: 'delisted' },
      }))
      .mockRejectedValueOnce(Object.assign(new Error('App delisted'), {
        statusCode: 404,
        data: { code: 'APP_UNAVAILABLE', reasonCode: 'delisted' },
      }))

    await expect(
      fetchAppsPlatformCached<{ app: { slug: string } }>(event as never, '/v1/apps/public/cook', { freshMs: 1_000, staleMs: 5_000 }),
    ).resolves.toEqual({ app: { slug: 'cook' } })

    vi.advanceTimersByTime(1_500)

    await expect(
      fetchAppsPlatformCached<{ app: { slug: string } }>(event as never, '/v1/apps/public/cook', { freshMs: 1_000, staleMs: 5_000 }),
    ).resolves.toEqual({ app: { slug: 'cook' } })
    await Promise.all(waitUntilPromises)

    await expect(
      fetchAppsPlatformCached<{ app: { slug: string } }>(event as never, '/v1/apps/public/cook', { freshMs: 1_000, staleMs: 5_000 }),
    ).rejects.toMatchObject({
      statusCode: 404,
      data: { code: 'APP_UNAVAILABLE', reasonCode: 'delisted' },
    })
    expect(h.fetch).toHaveBeenCalledTimes(3)
  })
})
