// @vitest-environment nuxt
import type { UserProfile } from '../../app/types/social'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, shallowRef } from 'vue'
import { clearNuxtState, useRuntimeConfig, useState } from '#imports'
import { useUserProfile } from '../../app/composables/useUserProfile'
import { clearPublicProfileClientCache, getCachedPublicProfileDirect, seedPublicProfileCache } from '../../app/utils/public-profile-client'

const h = vi.hoisted(() => ({
  getSession: vi.fn(),
  rawFetch: vi.fn(),
}))
const user = shallowRef<{ id: string } | null>(null)

mockNuxtImport('useYunleAuthClient', () => () => ({
  getSession: h.getSession,
}))
mockNuxtImport('useTcbAuth', () => () => ({ user }))

let profileFlow: ReturnType<typeof useUserProfile>

const Harness = defineComponent({
  setup() {
    profileFlow = useUserProfile()
    return () => null
  },
})

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    userId: 'u-1',
    login: 'alice',
    nickname: 'Alice',
    avatar: null,
    description: '',
    followersCount: 0,
    followingCount: 0,
    hideFollowers: false,
    hideFollowing: false,
    notifyOnFollow: true,
    isMember: false,
    ...overrides,
  }
}

describe('useUserProfile direct fetch, client cache, and write-through', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-06T00:00:00Z'))
    clearNuxtState()
    clearPublicProfileClientCache()
    const pub = useRuntimeConfig().public
    pub.financeOrigin = 'https://api.yunle.fun'
    user.value = { id: 'u-1' }
    useState<{ id: string } | null>('auth_user').value = { id: 'u-1' }
    h.getSession.mockReset()
    h.rawFetch.mockReset()
    vi.spyOn($fetch, 'raw').mockImplementation(h.rawFetch)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('reads directly via zero-preflight GET /v1/account/profiles without calling getSession', async () => {
    const harness = await mountSuspended(Harness)
    const alice = makeProfile()
    h.rawFetch.mockResolvedValueOnce({ ok: true, status: 200, _data: alice })

    await expect(profileFlow.getProfile({ userId: 'u-1' })).resolves.toEqual(alice)
    expect(h.getSession).not.toHaveBeenCalled()
    expect(h.rawFetch).toHaveBeenCalledWith('https://api.yunle.fun/v1/account/profiles', {
      query: { userId: 'u-1' },
      redirect: 'error',
      retry: 0,
      signal: expect.any(AbortSignal),
      ignoreResponseError: true,
    })

    // Dual-indexed by login: subsequent lookup by login hits memory cache with 0 network calls
    await expect(profileFlow.getProfile({ login: 'ALICE' })).resolves.toEqual(alice)
    expect(h.rawFetch).toHaveBeenCalledTimes(1)
    harness.unmount()
  })

  it('preserves a newer username when older profile reads complete late', async () => {
    const harness = await mountSuspended(Harness)
    const old = makeProfile()
    const updated = makeProfile({ login: 'fresh_login' })
    h.rawFetch.mockResolvedValue({ ok: true, status: 200, _data: old })
    const readUid = profileFlow.getProfile({ userId: old.userId })
    const readLogin = profileFlow.getProfile({ login: 'alice' })
    seedPublicProfileCache(updated)
    expect(await readUid).toEqual(updated)
    expect(await readLogin).toBeNull()
    expect(await profileFlow.getProfile({ login: 'fresh_login' })).toEqual(updated)
    expect(h.rawFetch).toHaveBeenCalledTimes(2)
    harness.unmount()
  })

  it('deduplicates concurrent getProfile calls and expires cache after 30s', async () => {
    const harness = await mountSuspended(Harness)
    const alice = makeProfile()
    let resolveFirst!: (val: { ok: boolean, status: number, _data: UserProfile }) => void
    h.rawFetch
      .mockImplementationOnce(() => new Promise((resolve) => {
        resolveFirst = resolve
      }))
      .mockResolvedValueOnce({ ok: true, status: 200, _data: { ...alice, nickname: 'Alice v2' } })

    const p1 = profileFlow.getProfile({ userId: 'u-1' })
    const p2 = profileFlow.getProfile({ userId: 'u-1' })
    expect(h.rawFetch).toHaveBeenCalledTimes(1)
    resolveFirst({ ok: true, status: 200, _data: alice })
    await expect(Promise.all([p1, p2])).resolves.toEqual([alice, alice])

    vi.advanceTimersByTime(31_000)
    await expect(profileFlow.getProfile({ userId: 'u-1' })).resolves.toEqual({ ...alice, nickname: 'Alice v2' })
    expect(h.rawFetch).toHaveBeenCalledTimes(2)
    harness.unmount()
  })

  it('seeds cache on upsertMyProfile, evicts old login on rename, and ignores stale writes after account switch', async () => {
    const harness = await mountSuspended(Harness)
    h.getSession.mockResolvedValue({
      data: { session: { access_token: 'user-jwt', user: { user_metadata: { is_anonymous: false } } } },
    })

    const v1 = makeProfile({ login: 'alice', nickname: 'Alice' })
    const v2 = makeProfile({ login: 'alice_new', nickname: 'Alice New' })
    h.rawFetch
      .mockResolvedValueOnce({ ok: true, status: 200, _data: v1 })
      .mockResolvedValueOnce({ ok: true, status: 200, _data: v2 })

    await expect(profileFlow.upsertMyProfile({ login: 'alice', nickname: 'Alice' })).resolves.toEqual(v1)
    await expect(profileFlow.getProfile({ login: 'alice' })).resolves.toEqual(v1)
    expect(h.rawFetch).toHaveBeenCalledTimes(1)

    // Rename login -> updates uid cache and evicts old login entry
    await expect(profileFlow.upsertMyProfile({ login: 'alice_new', nickname: 'Alice New' })).resolves.toEqual(v2)
    await expect(profileFlow.getProfile({ userId: 'u-1' })).resolves.toEqual(v2)
    await expect(profileFlow.getProfile({ login: 'alice_new' })).resolves.toEqual(v2)
    expect(h.rawFetch).toHaveBeenCalledTimes(2)

    // Old login no longer hits stale v1 cache
    h.rawFetch.mockResolvedValueOnce({ ok: true, status: 404 })
    await expect(profileFlow.getProfile({ login: 'alice' })).resolves.toBeNull()
    expect(h.rawFetch).toHaveBeenCalledTimes(3)

    // Stale write discarded on account switch must NOT overwrite cache
    let resolveStale!: (val: { ok: boolean, status: number, _data: UserProfile }) => void
    h.rawFetch.mockImplementationOnce(() => new Promise((resolve) => {
      resolveStale = resolve
    }))
    const pending = profileFlow.upsertMyProfile({ nickname: 'Stale' })
    await vi.waitFor(() => expect(h.rawFetch).toHaveBeenCalledTimes(4))
    user.value = { id: 'u-2' }
    useState<{ id: string } | null>('auth_user').value = { id: 'u-2' }
    resolveStale({ ok: true, status: 200, _data: makeProfile({ userId: 'u-1', nickname: 'Stale' }) })
    await expect(pending).resolves.toBeNull()
    await expect(profileFlow.getProfile({ userId: 'u-1' })).resolves.toEqual(v2)
    harness.unmount()
  })

  it('does not serve a warm uid cache hit before checking login on login-shaped identifier lookups', async () => {
    const harness = await mountSuspended(Harness)
    const uidOwner = makeProfile({ userId: 'alice', login: null, nickname: 'UID Owner' })
    const loginOwner = makeProfile({ userId: 'u-real-alice', login: 'alice', nickname: 'Real Alice' })

    h.rawFetch
      .mockResolvedValueOnce({ ok: true, status: 200, _data: uidOwner })
      .mockResolvedValueOnce({ ok: true, status: 200, _data: loginOwner })

    await expect(profileFlow.getProfile({ userId: 'alice' })).resolves.toEqual(uidOwner)
    await expect(getCachedPublicProfileDirect({ identifier: 'alice' }, {
      apiOrigin: 'https://api.yunle.fun',
      fetchRaw: h.rawFetch,
    })).resolves.toEqual(loginOwner)
    expect(h.rawFetch).toHaveBeenCalledTimes(2)
    harness.unmount()
  })

  it('never caches 404 or upstream failures', async () => {
    const harness = await mountSuspended(Harness)
    h.rawFetch
      .mockResolvedValueOnce({ ok: true, status: 404 })
      .mockRejectedValueOnce(new Error('network error'))
      .mockRejectedValueOnce(new Error('fallback error'))
      .mockResolvedValueOnce({ ok: true, status: 200, _data: makeProfile() })

    await expect(profileFlow.getProfile({ userId: 'u-1' })).resolves.toBeNull()
    await expect(profileFlow.getProfile({ userId: 'u-1' })).resolves.toBeNull()
    await expect(profileFlow.getProfile({ userId: 'u-1' })).resolves.toEqual(makeProfile())
    expect(h.rawFetch).toHaveBeenCalledTimes(4)
    harness.unmount()
  })

  it('falls back to same-origin /api/profile when direct api.yunle.fun fetch fails and caches the result', async () => {
    const harness = await mountSuspended(Harness)
    const alice = makeProfile()
    h.rawFetch
      .mockRejectedValueOnce(new Error('direct timeout'))
      .mockResolvedValueOnce({ ok: true, status: 200, _data: alice })

    await expect(profileFlow.getProfile({ userId: 'u-1' })).resolves.toEqual(alice)
    expect(h.rawFetch).toHaveBeenNthCalledWith(1, 'https://api.yunle.fun/v1/account/profiles', expect.objectContaining({
      query: { userId: 'u-1' },
    }))
    expect(h.rawFetch).toHaveBeenNthCalledWith(2, '/api/profile', {
      query: { userId: 'u-1' },
      redirect: 'error',
      retry: 0,
      credentials: 'same-origin',
      signal: expect.any(AbortSignal),
      ignoreResponseError: true,
    })

    // Seeded into memory cache after fallback
    await expect(profileFlow.getProfile({ login: 'alice' })).resolves.toEqual(alice)
    expect(h.rawFetch).toHaveBeenCalledTimes(2)
    harness.unmount()
  })

  it('passes fresh=1 and cache=no-store to /api/profile fallback when bypassCache is true', async () => {
    const harness = await mountSuspended(Harness)
    const alice = makeProfile()
    h.rawFetch
      .mockRejectedValueOnce(new Error('direct failed'))
      .mockResolvedValueOnce({ ok: true, status: 200, _data: alice })

    await expect(profileFlow.getProfile({ login: 'alice' }, { bypassCache: true, throwOnError: true })).resolves.toEqual(alice)
    expect(h.rawFetch).toHaveBeenNthCalledWith(2, '/api/profile', {
      query: { login: 'alice', fresh: '1' },
      redirect: 'error',
      retry: 0,
      credentials: 'same-origin',
      cache: 'no-store',
      signal: expect.any(AbortSignal),
      ignoreResponseError: true,
    })
    harness.unmount()
  })

  it('does not fall back to /api/profile when direct api.yunle.fun definitively returns 404', async () => {
    const harness = await mountSuspended(Harness)
    h.rawFetch.mockResolvedValueOnce({ ok: false, status: 404 })

    await expect(profileFlow.getProfile({ login: 'missing_user' })).resolves.toBeNull()
    expect(h.rawFetch).toHaveBeenCalledTimes(1)
    harness.unmount()
  })
})
