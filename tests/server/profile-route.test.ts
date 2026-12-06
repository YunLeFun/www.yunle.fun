import type { UserProfile } from '../../app/types/social'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  upstreamFetch: Object.assign(vi.fn(), { raw: vi.fn() }),
  setResponseHeader: vi.fn(),
  publicProfileBackend: 'shanghai',
  accountApiHttpUrl: 'https://api.example.test/account-api',
}))

vi.mock('#imports', () => ({
  useRuntimeConfig: () => ({
    accountApiHttpUrl: h.accountApiHttpUrl,
    publicProfileBackend: h.publicProfileBackend,
  }),
}))
vi.mock('#app/nuxt', () => ({
  useRuntimeConfig: () => ({
    accountApiHttpUrl: h.accountApiHttpUrl,
    publicProfileBackend: h.publicProfileBackend,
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
    h.publicProfileBackend = 'shanghai'
    h.accountApiHttpUrl = 'https://api.example.test/account-api'
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('uses the selected Guangzhou endpoint for login and exact UID without forwarding auth', async () => {
    h.publicProfileBackend = 'guangzhou'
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

  it('does not read another authority after an unavailable Guangzhou response', async () => {
    h.publicProfileBackend = 'guangzhou'
    h.upstreamFetch.raw.mockResolvedValueOnce({ status: 503 })
    await expect(profileHandler({ query: { identifier: 'alice' } } as never)).rejects.toMatchObject({ statusCode: 502 })
    expect(h.upstreamFetch.raw).toHaveBeenCalledTimes(1)
    expect(h.upstreamFetch).not.toHaveBeenCalled()
    expect(h.setResponseHeader).toHaveBeenLastCalledWith(expect.anything(), 'cache-control', 'no-store')
  })

  it('returns a public profile for a numeric route identifier', async () => {
    h.upstreamFetch.mockResolvedValue(profile)

    await expect(profileHandler({ query: { identifier: profile.userId } } as never)).resolves.toEqual(profile)
    expect(h.upstreamFetch).toHaveBeenCalledWith('https://api.example.test/account-api', {
      method: 'POST',
      body: { action: 'getProfile', userId: profile.userId },
      timeout: 5_000,
      retry: 1,
    })
    expect(h.setResponseHeader).toHaveBeenLastCalledWith(
      expect.anything(),
      'cache-control',
      'public, max-age=15, s-maxage=30, stale-while-revalidate=120',
    )
  })

  it('falls back from a valid login-shaped identifier to the immutable user id', async () => {
    const loginShapedProfile = { ...profile, userId: 'alice', login: null }
    h.upstreamFetch.mockResolvedValueOnce(null).mockResolvedValueOnce(loginShapedProfile)

    await expect(profileHandler({ query: { identifier: 'alice' } } as never)).resolves.toEqual(loginShapedProfile)
    expect(h.upstreamFetch).toHaveBeenNthCalledWith(1, h.accountApiHttpUrl, expect.objectContaining({
      body: { action: 'getProfile', login: 'alice' },
    }))
    expect(h.upstreamFetch).toHaveBeenNthCalledWith(2, h.accountApiHttpUrl, expect.objectContaining({
      body: { action: 'getProfile', userId: 'alice' },
    }))
  })

  it('returns 404 only after the upstream definitively reports no profile and never caches 404', async () => {
    h.upstreamFetch.mockResolvedValueOnce(null).mockResolvedValueOnce(profile)

    await expect(profileHandler({ query: { identifier: profile.userId } } as never)).rejects.toMatchObject({
      statusCode: 404,
    })
    expect(h.setResponseHeader).toHaveBeenLastCalledWith(expect.anything(), 'cache-control', 'no-store')

    await expect(profileHandler({ query: { identifier: profile.userId } } as never)).resolves.toEqual(profile)
    expect(h.upstreamFetch).toHaveBeenCalledTimes(2)
  })

  it('serves fresh SWR hits, deduplicates concurrent misses, and refreshes stale entries via waitUntil', async () => {
    let resolveFirst!: (value: UserProfile) => void
    h.upstreamFetch
      .mockImplementationOnce(() => new Promise((resolve) => {
        resolveFirst = resolve
      }))
      .mockResolvedValueOnce({ ...profile, nickname: 'updated' })

    const waitUntilPromises: Promise<unknown>[] = []
    const event = {
      query: { identifier: profile.userId },
      waitUntil: vi.fn((promise: Promise<unknown>) => {
        waitUntilPromises.push(promise)
      }),
    }

    const p1 = profileHandler(event as never)
    const p2 = profileHandler(event as never)
    expect(h.upstreamFetch).toHaveBeenCalledTimes(1)
    resolveFirst(profile)
    await expect(Promise.all([p1, p2])).resolves.toEqual([profile, profile])

    // Fresh hit within 30s
    await expect(profileHandler(event as never)).resolves.toEqual(profile)
    expect(h.upstreamFetch).toHaveBeenCalledTimes(1)

    // Stale window (35s > 30s, < 150s): returns stale value immediately and refreshes in background
    vi.advanceTimersByTime(35_000)
    await expect(profileHandler(event as never)).resolves.toEqual(profile)
    expect(event.waitUntil).toHaveBeenCalledTimes(1)
    expect(h.upstreamFetch).toHaveBeenCalledTimes(2)

    await Promise.all(waitUntilPromises)
    await expect(profileHandler(event as never)).resolves.toEqual({ ...profile, nickname: 'updated' })
    expect(h.upstreamFetch).toHaveBeenCalledTimes(2)
  })

  it('reports a retryable gateway error instead of disguising an upstream failure as not found', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    h.upstreamFetch.mockRejectedValue(new Error('upstream offline'))

    await expect(profileHandler({ query: { identifier: profile.userId } } as never)).rejects.toMatchObject({
      statusCode: 502,
    })
    expect(log).toHaveBeenCalledOnce()
    log.mockRestore()
  })

  it('fails fast with 503 when the server endpoint is not configured', async () => {
    h.accountApiHttpUrl = ''

    await expect(profileHandler({ query: { identifier: profile.userId } } as never)).rejects.toMatchObject({
      statusCode: 503,
    })
    expect(h.upstreamFetch).not.toHaveBeenCalled()
  })
})
