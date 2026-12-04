// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, shallowRef } from 'vue'
import { clearNuxtState, useRuntimeConfig, useState } from '#imports'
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

const Harness = defineComponent({
  setup() {
    followFlow = useFollow()
    notifFlow = useNotifications()
    profileFlow = useUserProfile()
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
})
