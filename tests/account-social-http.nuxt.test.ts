// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, shallowRef } from 'vue'
import { clearNuxtState, useRuntimeConfig, useState } from '#imports'
import { useCloudAchievements } from '../app/composables/useCloudAchievements'
import { useFeed } from '../app/composables/useFeed'
import { useFollow } from '../app/composables/useFollow'
import { useNotifications } from '../app/composables/useNotifications'
import { useUserProfile } from '../app/composables/useUserProfile'

const h = vi.hoisted(() => ({
  callFunction: vi.fn(),
  getSession: vi.fn(),
  rawFetch: vi.fn(),
}))
const user = shallowRef<{ id: string } | null>(null)

mockNuxtImport('useCloudbase', () => () => ({
  app: { callFunction: h.callFunction },
  auth: { getSession: h.getSession },
}))
mockNuxtImport('useTcbAuth', () => () => ({ user }))

let followFlow: ReturnType<typeof useFollow>
let notifFlow: ReturnType<typeof useNotifications>
let profileFlow: ReturnType<typeof useUserProfile>
let feedFlow: ReturnType<typeof useFeed>
let achievementsFlow: ReturnType<typeof useCloudAchievements>

const Harness = defineComponent({
  setup() {
    followFlow = useFollow()
    notifFlow = useNotifications()
    profileFlow = useUserProfile()
    feedFlow = useFeed()
    achievementsFlow = useCloudAchievements()
    return () => null
  },
})

describe('account social & inbox HTTP transport path', () => {
  beforeEach(() => {
    clearNuxtState()
    const pub = useRuntimeConfig().public
    pub.financeOrigin = 'https://api.yunle.fun'
    pub.cloudbaseEnvId = 'test-tenant-env'
    user.value = { id: 'user-1' }
    useState<{ id: string } | null>('auth_user').value = { id: 'user-1' }
    h.callFunction.mockReset()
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
    expect(h.rawFetch).toHaveBeenLastCalledWith('https://api.yunle.fun/account-api', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: { action: 'getRelation', targetId: 'target-1' },
      ignoreResponseError: true,
      timeout: 15_000,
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
    expect(h.rawFetch).toHaveBeenLastCalledWith('https://api.yunle.fun/account-api', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'authorization': 'Bearer user-jwt',
      },
      body: { action: 'followUser', targetId: 'target-1' },
      ignoreResponseError: true,
      timeout: 15_000,
      retry: 0,
    })
    expect(h.callFunction).not.toHaveBeenCalled()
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
    expect(h.rawFetch).toHaveBeenLastCalledWith('https://api.yunle.fun/account-api', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'authorization': 'Bearer user2-jwt',
      },
      body: { action: 'listNotifications', skip: 0, limit: 20, restrictionResponse: 'v1' },
      ignoreResponseError: true,
      timeout: 15_000,
      retry: 0,
    })
    expect(notifFlow.restricted.value).toBe(true)
    expect(h.callFunction).not.toHaveBeenCalled()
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
    expect(h.rawFetch).toHaveBeenLastCalledWith('https://api.yunle.fun/account-api', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'authorization': 'Bearer user-jwt',
      },
      body: { action: 'upsertMyProfile', profile: { nickname: '测试昵称' }, restrictionResponse: 'v1' },
      ignoreResponseError: true,
      timeout: 15_000,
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
    expect(h.callFunction).not.toHaveBeenCalled()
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
    expect(h.rawFetch).toHaveBeenLastCalledWith('https://api.yunle.fun/account-api', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'authorization': 'Bearer user-jwt',
      },
      body: { action: 'getFollowingFeed', skip: 0, limit: 10 },
      ignoreResponseError: true,
      timeout: 15_000,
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
    expect(h.rawFetch).toHaveBeenLastCalledWith('https://api.yunle.fun/account-api', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'authorization': 'Bearer user-jwt',
      },
      body: { action: 'recordCloudAchievementEvent', kind: 'explore', appId: 'app-1', eventId: expect.any(String), restrictionResponse: 'v1' },
      ignoreResponseError: true,
      timeout: 15_000,
      retry: 0,
    })
    expect(h.callFunction).not.toHaveBeenCalled()
    harness.unmount()
  })
})
