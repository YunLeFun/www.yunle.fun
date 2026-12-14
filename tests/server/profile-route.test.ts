import type { UserProfile } from '../../app/types/social'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  upstreamFetch: Object.assign(vi.fn(), { raw: vi.fn() }),
  setResponseHeader: vi.fn(),
  financeOrigin: 'https://api.yunle.fun',
}))

vi.mock('#imports', () => ({
  useRuntimeConfig: () => ({
    public: { financeOrigin: h.financeOrigin },
  }),
}))
vi.mock('#app/nuxt', () => ({
  useRuntimeConfig: () => ({
    public: { financeOrigin: h.financeOrigin },
  }),
}))

vi.stubGlobal('defineEventHandler', (handler: (event: unknown) => unknown) => handler)
vi.stubGlobal('setResponseHeader', h.setResponseHeader)
vi.stubGlobal('getQuery', (event: { query: Record<string, string> }) => event.query)
vi.stubGlobal('createError', (input: { statusCode: number, message?: string, statusMessage?: string, cause?: unknown }) => {
  return Object.assign(new Error(input.message ?? input.statusMessage), input)
})
vi.stubGlobal('$fetch', h.upstreamFetch)

const { default: profileHandler } = await import('../../server/api/profile.get')
const { clearPublicProfileCacheForTest } = await import('../../server/utils/public-profile-cache')

const profile: UserProfile = {
  userId: '2078850644063563776',
  login: null,
  nickname: 'raincither',
  avatar: null,
  description: '',
  followersCount: 0,
  followingCount: 1,
  hideFollowers: false,
  hideFollowing: false,
  notifyOnFollow: true,
  isMember: false,
}

describe('get /api/profile', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-06T00:00:00Z'))
    clearPublicProfileCacheForTest()
    h.upstreamFetch.mockReset()
    h.upstreamFetch.raw.mockReset()
    h.setResponseHeader.mockReset()
    h.financeOrigin = 'https://api.yunle.fun'
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('uses /v1/account/profiles for login and exact UID without forwarding auth', async () => {
    h.upstreamFetch.raw.mockResolvedValueOnce({ status: 404 }).mockResolvedValueOnce({ status: 200, _data: profile })
    await expect(profileHandler({ query: { identifier: 'alice' } } as never)).resolves.toEqual(profile)
    expect(h.upstreamFetch.raw.mock.calls.map(call => [call[0], call[1].query])).toEqual([
      ['https://api.yunle.fun/v1/account/profiles', { login: 'alice' }],
      ['https://api.yunle.fun/v1/account/profiles', { userId: 'alice' }],
    ])
    expect(h.upstreamFetch).not.toHaveBeenCalled()
    expect(h.setResponseHeader).toHaveBeenLastCalledWith(
      expect.anything(),
      'cache-control',
      'public, max-age=15, s-maxage=30, stale-while-revalidate=120',
    )
  })

  it('returns 502 after an unavailable upstream response', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    h.upstreamFetch.raw.mockResolvedValueOnce({ status: 503 })
    await expect(profileHandler({ query: { identifier: 'alice' } } as never)).rejects.toMatchObject({ statusCode: 502 })
    expect(h.upstreamFetch.raw).toHaveBeenCalledTimes(1)
    expect(h.setResponseHeader).toHaveBeenLastCalledWith(expect.anything(), 'cache-control', 'no-store')
    expect(log).toHaveBeenCalledOnce()
    log.mockRestore()
  })

  it('returns a public profile for a numeric route identifier', async () => {
    h.upstreamFetch.raw.mockResolvedValue({ status: 200, _data: profile })

    await expect(profileHandler({ query: { identifier: profile.userId } } as never)).resolves.toEqual(profile)
    expect(h.upstreamFetch.raw).toHaveBeenCalledWith('https://api.yunle.fun/v1/account/profiles', {
      query: { userId: profile.userId },
      redirect: 'error',
      retry: 0,
      timeout: 5_000,
      ignoreResponseError: true,
    })
    expect(h.setResponseHeader).toHaveBeenLastCalledWith(
      expect.anything(),
      'cache-control',
      'public, max-age=15, s-maxage=30, stale-while-revalidate=120',
    )
  })

  it('falls back from a valid login-shaped identifier to the immutable user id', async () => {
    const loginShapedProfile = { ...profile, userId: 'alice', login: null }
    h.upstreamFetch.raw
      .mockResolvedValueOnce({ status: 404 })
      .mockResolvedValueOnce({ status: 200, _data: loginShapedProfile })

    await expect(profileHandler({ query: { identifier: 'alice' } } as never)).resolves.toEqual(loginShapedProfile)
    expect(h.upstreamFetch.raw).toHaveBeenNthCalledWith(1, 'https://api.yunle.fun/v1/account/profiles', expect.objectContaining({
      query: { login: 'alice' },
    }))
    expect(h.upstreamFetch.raw).toHaveBeenNthCalledWith(2, 'https://api.yunle.fun/v1/account/profiles', expect.objectContaining({
      query: { userId: 'alice' },
    }))
  })

  it('returns 404 only after the upstream definitively reports no profile and never caches 404', async () => {
    h.upstreamFetch.raw
      .mockResolvedValueOnce({ status: 404 })
      .mockResolvedValueOnce({ status: 200, _data: profile })

    await expect(profileHandler({ query: { identifier: profile.userId } } as never)).rejects.toMatchObject({
      statusCode: 404,
    })
    expect(h.setResponseHeader).toHaveBeenLastCalledWith(expect.anything(), 'cache-control', 'no-store')

    await expect(profileHandler({ query: { identifier: profile.userId } } as never)).resolves.toEqual(profile)
    expect(h.upstreamFetch.raw).toHaveBeenCalledTimes(2)
  })

  it('serves fresh SWR hits, deduplicates concurrent misses, and refreshes stale entries via waitUntil', async () => {
    let resolveFirst!: (value: { status: number, _data: UserProfile }) => void
    h.upstreamFetch.raw
      .mockImplementationOnce(() => new Promise((resolve) => {
        resolveFirst = resolve
      }))
      .mockResolvedValueOnce({ status: 200, _data: { ...profile, nickname: 'updated' } })

    const waitUntilPromises: Promise<unknown>[] = []
    const event = {
      query: { identifier: profile.userId },
      waitUntil: vi.fn((promise: Promise<unknown>) => {
        waitUntilPromises.push(promise)
      }),
    }

    const p1 = profileHandler(event as never)
    const p2 = profileHandler(event as never)
    expect(h.upstreamFetch.raw).toHaveBeenCalledTimes(1)
    resolveFirst({ status: 200, _data: profile })
    await expect(Promise.all([p1, p2])).resolves.toEqual([profile, profile])

    // Fresh hit within 30s
    await expect(profileHandler(event as never)).resolves.toEqual(profile)
    expect(h.upstreamFetch.raw).toHaveBeenCalledTimes(1)

    // Stale window (35s > 30s, < 150s): returns stale value immediately and refreshes in background
    vi.advanceTimersByTime(35_000)
    await expect(profileHandler(event as never)).resolves.toEqual(profile)
    expect(event.waitUntil).toHaveBeenCalledTimes(1)
    expect(h.upstreamFetch.raw).toHaveBeenCalledTimes(2)

    await Promise.all(waitUntilPromises)
    await expect(profileHandler(event as never)).resolves.toEqual({ ...profile, nickname: 'updated' })
    expect(h.upstreamFetch.raw).toHaveBeenCalledTimes(2)
  })

  it('reports a retryable gateway error instead of disguising an upstream failure as not found', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    h.upstreamFetch.raw.mockRejectedValue(new Error('upstream offline'))

    await expect(profileHandler({ query: { identifier: profile.userId } } as never)).rejects.toMatchObject({
      statusCode: 502,
    })
    expect(log).toHaveBeenCalledOnce()
    log.mockRestore()
  })

  it('fails fast with 503 when financeOrigin is missing or invalid', async () => {
    h.financeOrigin = ''
    await expect(profileHandler({ query: { identifier: profile.userId } } as never)).rejects.toMatchObject({
      statusCode: 503,
    })

    h.financeOrigin = 'ftp://invalid.example'
    await expect(profileHandler({ query: { identifier: profile.userId } } as never)).rejects.toMatchObject({
      statusCode: 503,
    })
    expect(h.upstreamFetch.raw).not.toHaveBeenCalled()
  })

  it('bypasses SWR cache and preserves no-store when fresh=1 is requested', async () => {
    const updated = { ...profile, login: 'alice', nickname: 'Fresh Alice' }
    h.upstreamFetch.raw
      .mockResolvedValueOnce({ status: 200, _data: profile })
      .mockResolvedValueOnce({ status: 200, _data: updated })

    await expect(profileHandler({ query: { login: 'alice' } } as never)).resolves.toEqual(profile)
    expect(h.upstreamFetch.raw).toHaveBeenCalledTimes(1)

    await expect(profileHandler({ query: { login: 'alice', fresh: '1' } } as never)).resolves.toEqual(updated)
    expect(h.upstreamFetch.raw).toHaveBeenCalledTimes(2)
    expect(h.setResponseHeader).toHaveBeenLastCalledWith(expect.anything(), 'cache-control', 'no-store')
  })
})
