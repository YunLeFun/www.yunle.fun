import type { H3Event } from 'h3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mockFetch = vi.fn()
vi.stubGlobal('$fetch', mockFetch)

const { default: handler, clearClientReleaseCacheForTest } = await import('../../server/api/apps-platform/releases/[prefix].get')

const sampleManifest = {
  schemaVersion: 1,
  product: 'pad',
  updatedAt: '2026-12-24T04:00:00.000Z',
  platforms: {
    macos: {
      version: '0.1.1',
      tag: 'macos-v0.1.1',
      publishedAt: '2026-12-24T04:00:00.000Z',
      prerelease: false,
      checksumsUrl: 'https://dl.yunle.fun/pad/macos-v0.1.1/SHA256SUMS.txt',
      assets: [{
        id: 'macos-dmg',
        kind: 'dmg',
        arch: 'universal',
        label: '下载 macOS DMG',
        fileName: 'YunPadMac-0.1.1.dmg',
        url: 'https://dl.yunle.fun/pad/macos-v0.1.1/YunPadMac-0.1.1.dmg',
        size: 123456,
        sha256: 'a'.repeat(64),
      }],
    },
  },
}

function makeEvent(prefix: string) {
  const headers: Record<string, string> = {}
  return {
    event: {
      context: { params: { prefix } },
      node: {
        res: {
          setHeader: (k: string, v: string) => { headers[k.toLowerCase()] = v },
          getHeader: (k: string) => headers[k.toLowerCase()],
        },
      },
    } as unknown as H3Event,
    headers,
  }
}

describe('get /api/apps-platform/releases/[prefix]', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-24T04:00:00.000Z'))
    clearClientReleaseCacheForTest()
    mockFetch.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('rejects invalid prefixes with 400', async () => {
    const { event } = makeEvent('../secret')
    await expect(handler(event)).rejects.toMatchObject({ statusCode: 400 })
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('caches fresh responses and serves short cache-control on stale SWR hits', async () => {
    mockFetch.mockResolvedValue(sampleManifest)
    const first = makeEvent('pad')
    const r1 = await handler(first.event)
    expect(r1.manifest.product).toBe('pad')
    expect(first.headers['cache-control']).toBe('public, max-age=60, s-maxage=120, stale-while-revalidate=300')
    expect(mockFetch).toHaveBeenCalledTimes(1)

    // Still fresh after 30s
    vi.advanceTimersByTime(30_000)
    const second = makeEvent('pad')
    await handler(second.event)
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(second.headers['cache-control']).toBe('public, max-age=60, s-maxage=120, stale-while-revalidate=300')

    // Stale window at 90s: returns stale without renewing full downstream cache lifetime
    vi.advanceTimersByTime(60_000)
    const third = makeEvent('pad')
    await handler(third.event)
    expect(third.headers['cache-control']).toBe('public, max-age=0, s-maxage=0, stale-while-revalidate=60')
    expect(mockFetch).toHaveBeenCalledTimes(2)
  })

  it('returns 404 and evicts stale cache entry when upstream removes manifest', async () => {
    mockFetch.mockResolvedValueOnce(sampleManifest)
    const first = makeEvent('pad')
    await handler(first.event)

    // Advance past stale window so fetch runs synchronously
    vi.advanceTimersByTime(400_000)
    mockFetch.mockRejectedValueOnce({ statusCode: 404 })
    const second = makeEvent('pad')
    await expect(handler(second.event)).rejects.toMatchObject({ statusCode: 404 })

    // Next call must re-fetch rather than serving evicted entry
    mockFetch.mockResolvedValueOnce(sampleManifest)
    const third = makeEvent('pad')
    const r3 = await handler(third.event)
    expect(r3.manifest.product).toBe('pad')
    expect(mockFetch).toHaveBeenCalledTimes(3)
  })

  it('returns 502 on invalid manifest payload or upstream failure', async () => {
    mockFetch.mockResolvedValueOnce({ schemaVersion: 1, product: 'wrong' })
    const bad = makeEvent('pad')
    await expect(handler(bad.event)).rejects.toMatchObject({ statusCode: 502 })

    mockFetch.mockRejectedValueOnce(new Error('network down'))
    const down = makeEvent('pad')
    await expect(handler(down.event)).rejects.toMatchObject({ statusCode: 502 })
  })
})
