// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, shallowRef } from 'vue'
import { clearNuxtState, useRuntimeConfig, useState } from '#imports'
import { useAiPoints } from '../app/composables/useAiPoints'
import { useAvatarUpload } from '../app/composables/useAvatarUpload'
import { useCloudAchievements } from '../app/composables/useCloudAchievements'
import { useCoin } from '../app/composables/useCoin'
import { useFeed } from '../app/composables/useFeed'
import { useFollow } from '../app/composables/useFollow'
import { useNotifications } from '../app/composables/useNotifications'
import { useUserProfile } from '../app/composables/useUserProfile'
import { clearPublicProfileClientCache } from '../app/utils/public-profile-client'

const h = vi.hoisted(() => ({
  getSession: vi.fn(),
  rawFetch: vi.fn(),
}))
const user = shallowRef<{ id: string } | null>(null)

mockNuxtImport('useYunleAuthClient', () => () => ({
  getSession: h.getSession,
}))
mockNuxtImport('useTcbAuth', () => () => ({ user }))

let followFlow: ReturnType<typeof useFollow>
let notifFlow: ReturnType<typeof useNotifications>
let profileFlow: ReturnType<typeof useUserProfile>
let feedFlow: ReturnType<typeof useFeed>
let achievementsFlow: ReturnType<typeof useCloudAchievements>
let avatarFlow: ReturnType<typeof useAvatarUpload>
let coinFlow: ReturnType<typeof useCoin>

const Harness = defineComponent({
  setup() {
    followFlow = useFollow()
    notifFlow = useNotifications()
    profileFlow = useUserProfile()
    feedFlow = useFeed()
    achievementsFlow = useCloudAchievements()
    avatarFlow = useAvatarUpload()
    coinFlow = useCoin()
    return () => null
  },
})

describe('account social & inbox HTTP transport path', () => {
  beforeEach(() => {
    clearNuxtState()
    clearPublicProfileClientCache()
    const pub = useRuntimeConfig().public
    pub.financeOrigin = 'https://api.yunle.fun'
    user.value = { id: 'user-1' }
    useState<{ id: string } | null>('auth_user').value = { id: 'user-1' }
    h.getSession.mockReset()
    h.rawFetch.mockReset()
    vi.spyOn($fetch, 'raw').mockImplementation(h.rawFetch)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('uses anonymous HTTP for true guest public reads and requires valid Bearer session for follow writes', async () => {
    user.value = null
    useState<{ id: string } | null>('auth_user').value = null
    const harness = await mountSuspended(Harness)

    h.getSession.mockResolvedValue({
      data: { session: { access_token: 'anon-jwt', user: { is_anonymous: true } } },
    })
    h.rawFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      _data: { isFollowing: false, isFollowedBy: false },
    })

    await expect(followFlow.getRelation('target-1')).resolves.toEqual({
      isFollowing: false,
      isFollowedBy: false,
    })
    expect(h.rawFetch).toHaveBeenLastCalledWith('https://api.yunle.fun/v1/social/relations/target-1', {
      method: 'GET',
      headers: {},
      ignoreResponseError: true,
      signal: expect.any(AbortSignal),
      redirect: 'error',
      credentials: 'omit',
      retry: 0,
    })

    user.value = { id: 'user-1' }
    useState<{ id: string } | null>('auth_user').value = { id: 'user-1' }
    await expect(followFlow.follow('target-1')).rejects.toMatchObject({
      message: '请先登录',
      httpStatus: 401,
      code: 'unauthorized',
    })
    expect(h.rawFetch).toHaveBeenCalledOnce()

    h.getSession.mockResolvedValue({
      data: { session: { access_token: 'user-jwt', user: { user_metadata: { is_anonymous: false } } } },
    })
    h.rawFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      _data: { following: true, deduped: false },
    })

    await expect(followFlow.follow('target-1')).resolves.toEqual({
      following: true,
      deduped: false,
    })
    expect(h.rawFetch).toHaveBeenLastCalledWith('https://api.yunle.fun/v1/social/following/target-1', {
      method: 'PUT',
      headers: {
        authorization: 'Bearer user-jwt',
      },
      ignoreResponseError: true,
      signal: expect.any(AbortSignal),
      redirect: 'error',
      credentials: 'omit',
      retry: 0,
    })
    harness.unmount()
  })

  it('handles notifications restrictionResponse and discards stale responses after account switch', async () => {
    const harness = await mountSuspended(Harness)
    h.getSession.mockResolvedValue({
      data: { session: { access_token: 'user-jwt', user: { user_metadata: { is_anonymous: false } } } },
    })

    let resolveUnread!: (value: { ok: boolean, status: number, _data: unknown }) => void
    h.rawFetch.mockImplementationOnce(() => new Promise((resolve) => {
      resolveUnread = resolve
    }))

    const pendingUnread = notifFlow.refreshUnread()
    await vi.waitFor(() => expect(h.rawFetch).toHaveBeenCalledOnce())
    user.value = { id: 'user-2' }
    resolveUnread({ ok: true, status: 200, _data: { unread: 9 } })
    await pendingUnread
    expect(notifFlow.unread.value).toBe(0)

    h.getSession.mockResolvedValue({
      data: { session: { access_token: 'user2-jwt', user: { user_metadata: { is_anonymous: false } } } },
    })
    h.rawFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      _data: { ok: false, code: 'synthetic_action_forbidden', retryable: false },
    })
    await expect(notifFlow.list()).resolves.toEqual({ items: [], nextSkip: null })
    expect(h.rawFetch).toHaveBeenLastCalledWith('https://api.yunle.fun/v1/social/notifications', {
      method: 'GET',
      headers: {
        authorization: 'Bearer user2-jwt',
      },
      query: { skip: 0, limit: 20, restrictionResponse: 'v1' },
      ignoreResponseError: true,
      signal: expect.any(AbortSignal),
      redirect: 'error',
      credentials: 'omit',
      retry: 0,
    })
    expect(notifFlow.restricted.value).toBe(true)
    harness.unmount()
  })

  it('routes upsertMyProfile over Bearer HTTP and discards stale writes on account switch', async () => {
    const harness = await mountSuspended(Harness)
    h.getSession.mockResolvedValue({
      data: { session: { access_token: 'user-jwt', user: { user_metadata: { is_anonymous: false } } } },
    })

    let resolveProfile!: (value: { ok: boolean, status: number, _data: unknown }) => void
    h.rawFetch.mockImplementationOnce(() => new Promise((resolve) => {
      resolveProfile = resolve
    }))

    const pendingWrite = profileFlow.upsertMyProfile({ nickname: '测试昵称' })
    await vi.waitFor(() => expect(h.rawFetch).toHaveBeenCalledOnce())
    expect(h.rawFetch).toHaveBeenLastCalledWith('https://api.yunle.fun/v1/account/profiles/me', {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        'authorization': 'Bearer user-jwt',
      },
      query: { restrictionResponse: 'v1' },
      body: { nickname: '测试昵称' },
      ignoreResponseError: true,
      signal: expect.any(AbortSignal),
      redirect: 'error',
      credentials: 'omit',
      retry: 0,
    })
    user.value = { id: 'user-2' }
    useState<{ id: string } | null>('auth_user').value = { id: 'user-2' }
    resolveProfile({
      ok: true,
      status: 200,
      _data: { userId: 'user-1', nickname: '测试昵称' },
    })
    await expect(pendingWrite).resolves.toBeNull()
    harness.unmount()
  })

  it('routes getFollowingFeed and explore cloud achievement over Bearer HTTP without callFunction', async () => {
    const harness = await mountSuspended(Harness)
    h.getSession.mockResolvedValue({
      data: { session: { access_token: 'user-jwt', user: { user_metadata: { is_anonymous: false } } } },
    })
    h.rawFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      _data: {
        items: [{ type: 'app', appId: 'app-1', slug: 'cook', name: 'Cook', icon: '', description: '', owner: { userId: 'u-bob', login: 'bob', nickname: 'Bob', avatar: null }, createdAt: 1, updatedAt: 2 }],
        nextSkip: null,
      },
    })
    const feed = await feedFlow.getFollowingFeed({ skip: 0, limit: 10 })
    expect(feed.items).toHaveLength(1)
    expect(h.rawFetch).toHaveBeenLastCalledWith('https://api.yunle.fun/v1/social/feed', {
      method: 'GET',
      headers: {
        authorization: 'Bearer user-jwt',
      },
      query: { skip: 0, limit: 10 },
      ignoreResponseError: true,
      signal: expect.any(AbortSignal),
      redirect: 'error',
      credentials: 'omit',
      retry: 0,
    })

    h.rawFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      _data: {
        items: [
          { id: 'first-cloud', name: '初见云', description: 'd', effect: 'first', condition: 'c', goal: 1, progress: 1, unlockedAt: 1 },
          { id: 'aurora-cloud', name: '极光云', description: 'd', effect: 'aurora', condition: 'c', goal: 3, progress: 1, unlockedAt: null },
        ],
        equippedId: 'first-cloud',
        revision: 2,
      },
    })
    await expect(achievementsFlow.record({ kind: 'explore', appId: 'app-1' })).resolves.toBe(true)
    expect(h.rawFetch).toHaveBeenLastCalledWith('https://api.yunle.fun/v1/account/achievements/events', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'authorization': 'Bearer user-jwt',
      },
      query: { restrictionResponse: 'v1' },
      body: { kind: 'explore', appId: 'app-1', eventId: expect.any(String) },
      ignoreResponseError: true,
      signal: expect.any(AbortSignal),
      redirect: 'error',
      credentials: 'omit',
      retry: 0,
    })
    harness.unmount()
  })

  it('routes uploadAvatar and reconcileOrders over Bearer HTTP and resolves both new and legacy avatar URLs', async () => {
    const harness = await mountSuspended(Harness)
    h.getSession.mockResolvedValue({
      data: { session: { access_token: 'user-jwt', user: { user_metadata: { is_anonymous: false } } } },
    })
    h.rawFetch
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        _data: {
          fileID: 'https://assets.yunle.fun/avatars/0123456789abcdef_1790000000000_12345678.png',
          cloudPath: 'avatars/0123456789abcdef_1790000000000_12345678.png',
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        _data: { reconciled: 2, paid: 1 },
      })

    const file = new File([new Uint8Array([0x89, 0x50, 0x4E, 0x47])], 'avatar.png', { type: 'image/png' })
    const uploaded = await avatarFlow.uploadAvatar(file)
    expect(uploaded).toBe('https://assets.yunle.fun/avatars/0123456789abcdef_1790000000000_12345678.png')
    expect(h.rawFetch).toHaveBeenNthCalledWith(1, 'https://api.yunle.fun/v1/avatars', expect.objectContaining({
      method: 'POST',
      headers: { 'content-type': 'application/json', 'authorization': 'Bearer user-jwt' },
      body: expect.objectContaining({
        contentType: 'image/png',
        data: expect.stringMatching(/^data:image\/png;base64,/),
      }),
    }))

    await expect(coinFlow.reconcileOrders()).resolves.toEqual({ reconciled: 2, paid: 1 })
    expect(h.rawFetch).toHaveBeenNthCalledWith(2, 'https://api.yunle.fun/v1/payments/wechat/orders/reconcile', expect.objectContaining({
      method: 'POST',
      headers: { 'content-type': 'application/json', 'authorization': 'Bearer user-jwt' },
      body: {},
    }))

    h.rawFetch.mockResolvedValueOnce({ ok: true, status: 200, _data: { fileID: 'https://other.example/avatars/test.png' } })
    await expect(avatarFlow.uploadAvatar(file)).rejects.toThrow('头像上传失败')
    harness.unmount()
  })

  it('uses the session transport for both ledgers and refuses another owner', async () => {
    const harness = await mountSuspended(Harness)
    h.getSession.mockResolvedValue({
      data: { session: { access_token: 'user-jwt', user: { is_anonymous: false } } },
    })
    const tx = { _id: 'c', userId: 'user-1', type: 'gift', amount: 1, balanceAfter: 1, createdAt: 1 }
    h.rawFetch.mockResolvedValueOnce({ ok: true, status: 200, _data: { items: [tx], nextSkip: 3 } })
    await expect(coinFlow.listTransactions({ skip: 2, limit: 1 })).resolves.toMatchObject({ nextSkip: 3 })
    expect(h.rawFetch).toHaveBeenLastCalledWith('https://api.yunle.fun/v1/billing/transactions', expect.objectContaining({
      method: 'GET',
      headers: { authorization: 'Bearer user-jwt' },
      query: { skip: 2, limit: 1 },
    }))
    h.rawFetch.mockResolvedValueOnce({ ok: true, status: 200, _data: { items: [{ ...tx, userId: 'other' }], nextSkip: null } })
    await expect(coinFlow.listTransactions()).rejects.toThrow()
    let points!: ReturnType<typeof useAiPoints>
    const panel = await mountSuspended(defineComponent({
      setup() {
        points = useAiPoints()
        return () => null
      },
    }))
    h.rawFetch.mockImplementation(async (url: string) => ({
      ok: true,
      status: 200,
      _data: url.endsWith('/transactions') ? { schemaVersion: 2, items: [], nextCursor: null } : { account: { availableMicroPoints: 100 } },
    }))
    await points.refresh()
    expect(points.error.value).toBeNull()
    expect(h.rawFetch).toHaveBeenCalledWith('https://api.yunle.fun/v1/billing/ai-points/transactions', expect.objectContaining({
      method: 'GET',
      headers: { authorization: 'Bearer user-jwt' },
      query: { limit: 20 },
    }))
    const current = points.account.value!
    points.applyExchange({
      exchangeId: 'previous-exchange',
      coinAmount: 10,
      coinBalance: 20,
      creditedMicroPoints: 100_000,
      account: { ...current, availableMicroPoints: 100_000 },
      deduped: true,
    })
    expect(points.account.value?.availableMicroPoints).toBe(100)
    await vi.waitFor(() => expect(points.loading.value).toBe(false))
    h.rawFetch.mockImplementation(async (url: string) => {
      if (url.endsWith('/transactions'))
        throw new Error('offline')
      return { ok: true, status: 200, _data: { account: { availableMicroPoints: 200 } } }
    })
    await points.refresh()
    expect(points.account.value?.availableMicroPoints).toBe(200)
    expect(points.error.value).toContain('AI 点数明细暂时无法加载')
    panel.unmount()
    harness.unmount()
  })

  it('keeps a newer balance when an older request finishes after a reward refresh', async () => {
    const harness = await mountSuspended(Harness)
    h.getSession.mockResolvedValue({
      data: { session: { access_token: 'user-jwt', user: { is_anonymous: false } } },
    })
    let finish!: () => void
    h.rawFetch.mockReturnValueOnce(new Promise((resolve) => {
      finish = () => resolve({ ok: true, status: 200, _data: { coin: 10 } })
    })).mockResolvedValueOnce({ ok: true, status: 200, _data: { coin: 20 } })
    const earlier = coinFlow.refresh()
    await vi.waitFor(() => expect(h.rawFetch).toHaveBeenCalledTimes(1))
    await coinFlow.refresh({ force: true })
    finish()
    await earlier
    expect(coinFlow.balance.value).toBe(20)
    harness.unmount()
  })

  it('deduplicates concurrent useCoin.refresh() calls for the same user', async () => {
    const harness = await mountSuspended(Harness)
    h.getSession.mockResolvedValue({
      data: { session: { access_token: 'user-jwt', user: { user_metadata: { is_anonymous: false } } } },
    })
    h.rawFetch.mockResolvedValue({
      ok: true,
      status: 200,
      _data: { coin: 88, membership: { isActive: false, level: null, expireAt: null } },
    })

    const [first, second] = await Promise.all([coinFlow.refresh(), coinFlow.refresh()])
    expect(first?.coin).toBe(88)
    expect(second?.coin).toBe(88)
    expect(h.rawFetch).toHaveBeenCalledTimes(1)
    expect(h.rawFetch).toHaveBeenCalledWith('https://api.yunle.fun/v1/account/me', expect.objectContaining({
      method: 'GET',
      headers: { authorization: 'Bearer user-jwt' },
    }))
    harness.unmount()
  })
})
