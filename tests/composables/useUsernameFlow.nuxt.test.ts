// @vitest-environment nuxt
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearNuxtState, useRuntimeConfig } from '#imports'
import { useTcbAuthCore } from '../../app/composables/auth/useAuthCore'
import { useUserProfile } from '../../app/composables/useUserProfile'
import { clearPublicProfileClientCache, seedPublicProfileCache } from '../../app/utils/public-profile-client'

const h = vi.hoisted(() => ({
  getSession: vi.fn(),
  setSession: vi.fn(),
  clearSession: vi.fn(),
  rawFetch: vi.fn(),
  toastAdd: vi.fn(),
}))

mockNuxtImport('useYunleAuthClient', () => () => ({
  getSession: h.getSession,
  setSession: h.setSession,
  clearSession: h.clearSession,
}))
mockNuxtImport('useAppToast', () => () => ({ add: h.toastAdd }))

describe('custom username flow in useAuthCore', () => {
  beforeEach(() => {
    clearNuxtState()
    clearPublicProfileClientCache()
    const pub = useRuntimeConfig().public
    pub.financeOrigin = 'https://api.yunle.fun'
    pub.cookieSession = false

    h.getSession.mockReset().mockResolvedValue({
      data: { session: { access_token: 'user-jwt', user: { id: 'u1' } } },
      error: null,
    })
    h.setSession.mockReset()
    h.clearSession.mockReset()
    h.toastAdd.mockReset()
    h.rawFetch.mockReset()
    vi.spyOn($fetch, 'raw').mockImplementation(h.rawFetch)
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('immediately updates user.login and penetrates the 30s public profile cache', async () => {
    const core = useTcbAuthCore()
    const { getProfile } = useUserProfile()

    core.user.value = {
      id: 'u1',
      login: 'tmp_ftddhqtxqnsw',
      email: null,
      phone: null,
      nickname: '云游者_u1',
      avatar: null,
      description: '',
      gender: '',
      role: 'USER',
      hasPassword: true,
      providers: [],
      identities: [],
      createdAt: '',
      updatedAt: '',
    }

    // Seed warm 30s cache with the old temporary handle (the stale state that used to revert UI)
    seedPublicProfileCache({
      userId: 'u1',
      login: 'tmp_ftddhqtxqnsw',
      nickname: '云游者_u1',
      avatar: null,
      description: '',
      followersCount: 0,
      followingCount: 0,
      hideFollowers: false,
      hideFollowing: false,
      notifyOnFollow: true,
      isMember: false,
    })

    h.rawFetch
      // 1. Pre-submit availability check
      .mockResolvedValueOnce({ ok: true, status: 404, _data: null })
      // 2. PATCH /v1/account/profiles/me
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        _data: {
          userId: 'u1',
          login: 'yunyou_dev',
          nickname: '云游者_u1',
          avatar: null,
          description: '',
          followersCount: 0,
          followingCount: 0,
          hideFollowers: false,
          hideFollowing: false,
          notifyOnFollow: true,
          isMember: false,
        },
      })

    await core.setUsername('  YunYou_Dev  ')

    expect(core.user.value?.login).toBe('yunyou_dev')
    expect(h.toastAdd).toHaveBeenCalledWith(expect.objectContaining({
      title: '修改成功',
      description: '您的用户名已设置为 @yunyou_dev',
      color: 'success',
    }))

    // Subsequent cached read returns the new login instead of reverting to tmp_*
    const cachedProfile = await getProfile({ userId: 'u1' })
    expect(cachedProfile?.login).toBe('yunyou_dev')
  })

  it('rejects test-account restrictions instead of faking success', async () => {
    const core = useTcbAuthCore()
    const { syncRestricted } = useUserProfile()

    core.user.value = {
      id: 'u-test',
      login: 'tmp_testuser1',
      email: null,
      phone: null,
      nickname: '测试号',
      avatar: null,
      description: '',
      role: 'USER',
      hasPassword: true,
      providers: [],
      identities: [],
      createdAt: '',
      updatedAt: '',
    }

    h.rawFetch
      .mockResolvedValueOnce({ ok: true, status: 404, _data: null })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        _data: { ok: false, code: 'synthetic_action_forbidden', retryable: false },
      })

    await expect(core.setUsername('custom_test_id')).rejects.toThrow('测试账号暂不支持修改用户名')
    expect(syncRestricted.value).toBe(true)
    expect(core.user.value?.login).toBe('tmp_testuser1')
    expect(h.toastAdd).not.toHaveBeenCalled()
  })

  it('rejects a username already owned by another account before patching', async () => {
    const core = useTcbAuthCore()
    core.user.value = {
      id: 'u1',
      login: 'tmp_ftddhqtxqnsw',
      email: null,
      phone: null,
      nickname: 'Alice',
      avatar: null,
      description: '',
      role: 'USER',
      hasPassword: true,
      providers: [],
      identities: [],
      createdAt: '',
      updatedAt: '',
    }

    h.rawFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      _data: {
        userId: 'u-other',
        login: 'taken_handle',
        nickname: 'Other',
        avatar: null,
        description: '',
        followersCount: 0,
        followingCount: 0,
        hideFollowers: false,
        hideFollowing: false,
        notifyOnFollow: true,
        isMember: false,
      },
    })

    await expect(core.setUsername('taken_handle')).rejects.toThrow('该用户名已被占用，请换一个试试')
    expect(h.rawFetch).toHaveBeenCalledOnce()
  })

  it('rejects mismatched writes and cancels a save if the account changes mid-check', async () => {
    const core = useTcbAuthCore()
    const first = { id: 'u1', login: 'tmp_ftddhqtxqnsw' }
    core.user.value = first as never
    h.rawFetch.mockResolvedValueOnce({ ok: false, status: 404 })
      .mockResolvedValueOnce({ ok: true, status: 200, _data: { userId: 'other', login: 'new_name' } })
    await expect(core.setUsername('new_name')).rejects.toThrow('用户名设置失败')
    expect(core.user.value).toEqual(first)
    h.rawFetch.mockImplementationOnce(async () => {
      core.user.value = { ...first, id: 'u2' } as never
      return { ok: false, status: 404 }
    })
    await expect(core.setUsername('new_name')).rejects.toThrow('用户名状态已变化')
    expect(core.user.value?.login).toBe(first.login)
    expect(h.rawFetch).toHaveBeenCalledTimes(3)
    expect(h.toastAdd).not.toHaveBeenCalled()
  })

  it('refuses changing a finalized non-temporary username', async () => {
    const core = useTcbAuthCore()
    core.user.value = {
      id: 'u1',
      login: 'alice_formal',
      email: null,
      phone: null,
      nickname: 'Alice',
      avatar: null,
      description: '',
      role: 'USER',
      hasPassword: true,
      providers: [],
      identities: [],
      createdAt: '',
      updatedAt: '',
    }

    await expect(core.setUsername('another_name')).rejects.toThrow('用户名已设置，不可修改')
    expect(h.rawFetch).not.toHaveBeenCalled()
  })

  it('refuses setUsername when profile state failed to load', async () => {
    const core = useTcbAuthCore()
    core.user.value = {
      id: 'u1',
      login: null,
      email: null,
      phone: null,
      nickname: 'User',
      avatar: null,
      description: '',
      role: 'USER',
      hasPassword: true,
      providers: [],
      identities: [],
      createdAt: '',
      updatedAt: '',
    }
    core.profileLoadFailed.value = true

    await expect(core.setUsername('yunyoujun')).rejects.toThrow('用户名状态暂未同步，请刷新后重试')
    expect(h.rawFetch).not.toHaveBeenCalled()
  })
})
