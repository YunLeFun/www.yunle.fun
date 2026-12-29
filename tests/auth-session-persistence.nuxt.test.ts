// @vitest-environment nuxt
import { mockNuxtImport, registerEndpoint } from '@nuxt/test-utils/runtime'
import { readBody } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref, watch } from 'vue'
import { useTcbAuthCore } from '../app/composables/auth/useAuthCore'
import { useServerSession } from '../app/composables/auth/useServerSession'
import authMiddleware from '../app/middleware/auth.global'
import { fetchOidcUserInfo } from '../app/utils/yunle-oidc'

const sessionState = ref<{ user?: { uid: string, name?: string }, loggedInAt?: number } | null>(null)
const readyState = ref(true)

const h = vi.hoisted(() => ({
  auth: {
    getSession: vi.fn(),
    setSession: vi.fn(),
    clearSession: vi.fn(),
    startLogin: vi.fn(),
    completeCallback: vi.fn(),
    redirectToLogout: vi.fn(),
  },
  userInfo: null as Record<string, unknown> | null,
  onLogin: vi.fn(),
  onBootstrap: vi.fn(),
  onLogout: vi.fn(),
  getProfile: vi.fn(async () => null as Record<string, unknown> | null),
  upsertMyProfile: vi.fn(async () => ({ userId: 'uid-1', login: 'alice', nickname: 'Alice', avatar: null, description: '' })),
  refreshAccountAccess: vi.fn(async () => ({ restricted: false })),
  resumeAfterSessionRecovery: vi.fn(async () => {}),
  fetchServerSession: vi.fn(async () => {}),
  navigateTo: vi.fn((to: unknown) => to),
}))

registerEndpoint('/api/session/login', {
  method: 'POST',
  handler: async (event) => {
    const body = await readBody(event)
    return h.onLogin(body)
  },
})

registerEndpoint('/api/session/bootstrap', {
  method: 'POST',
  handler: () => h.onBootstrap(),
})

registerEndpoint('/api/session/logout', {
  method: 'POST',
  handler: () => h.onLogout(),
})

mockNuxtImport('useYunleAuthClient', () => () => h.auth)

mockNuxtImport('useUserSession', () => () => ({
  ready: computed(() => readyState.value),
  loggedIn: computed(() => Boolean(sessionState.value?.user)),
  user: computed(() => sessionState.value?.user || null),
  session: sessionState,
  fetch: async () => {
    await h.fetchServerSession()
    readyState.value = true
  },
  clear: vi.fn(async () => { sessionState.value = null }),
  openInPopup: vi.fn(),
}))

mockNuxtImport('useAppToast', () => () => ({ add: vi.fn() }))
mockNuxtImport('useUserProfile', () => () => ({
  getProfile: h.getProfile,
  upsertMyProfile: h.upsertMyProfile,
  syncRestricted: ref(false),
}))
mockNuxtImport('useAccountAccess', () => () => ({
  access: ref({ restricted: false }),
  refresh: h.refreshAccountAccess,
  clear: vi.fn(),
}))
mockNuxtImport('navigateTo', () => h.navigateTo)

vi.mock('../app/composables/auth/useAcquisition', () => ({
  useAuthAcquisition: () => ({
    resumeAfterSessionRecovery: h.resumeAfterSessionRecovery,
  }),
}))

vi.mock('~/utils/yunle-oidc', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../app/utils/yunle-oidc')>()
  return {
    ...actual,
    fetchOidcUserInfo: vi.fn(async () => {
      if (!h.userInfo)
        throw new Error('登录态已失效，请重新登录')
      return h.userInfo
    }),
  }
})

function createDeferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('auth session persistence & dual-layer synchronization', () => {
  beforeEach(() => {
    const nuxtApp = useNuxtApp() as Record<string, unknown>
    nuxtApp._authCheckPromise = undefined
    nuxtApp._serverSessionQueue = undefined
    nuxtApp._serverSessionBootstrapInflight = undefined
    nuxtApp._serverSessionLastSealedAccessToken = undefined
    nuxtApp._serverSessionEpoch = 0
    if (nuxtApp.payload && typeof nuxtApp.payload === 'object')
      delete (nuxtApp.payload as Record<string, unknown>).prerenderedAt

    const config = useRuntimeConfig()
    config.public.cookieSession = true

    useState<unknown>('auth_user').value = null
    useState<boolean>('auth_ready').value = false
    useState<number>('auth_epoch').value = 0
    useState<boolean>('needs_onboarding').value = false
    sessionState.value = null
    readyState.value = true

    h.userInfo = null
    h.auth.getSession.mockReset()
    h.auth.setSession.mockReset()
    h.auth.clearSession.mockReset()
    h.auth.redirectToLogout.mockReset()
    h.onLogin.mockReset()
    h.onBootstrap.mockReset()
    h.onLogout.mockReset()
    h.getProfile.mockReset().mockResolvedValue(null)
    h.upsertMyProfile.mockClear()
    h.refreshAccountAccess.mockClear()
    h.fetchServerSession.mockClear()
    h.navigateTo.mockClear()
  })

  it('restores rotated accessToken from /api/session/bootstrap without refreshToken in JS and deduplicates concurrent bootstraps', async () => {
    let memorySession: { access_token: string, refresh_token: string, expires_at: number, user: { id: string } } | null = null

    h.auth.getSession.mockImplementation(async () => ({
      data: { session: memorySession },
      error: null,
    }))
    h.auth.setSession.mockImplementation((next: { accessToken: string, refreshToken?: string, expiresAt?: number, userId?: string }) => {
      memorySession = {
        access_token: next.accessToken,
        refresh_token: next.refreshToken !== undefined ? next.refreshToken : (memorySession?.refresh_token || ''),
        expires_at: next.expiresAt ?? Date.now() + 3600_000,
        user: { id: next.userId || '' },
      }
    })
    h.onBootstrap.mockResolvedValue({
      accessToken: 'access-rotated',
      expiresAt: Date.now() + 3600_000,
      user: { uid: 'uid-1', name: '云游者' },
      loggedInAt: 1700000000000,
    })

    const { bootstrapFromCookie, setServerSession } = useServerSession()
    const [first, second] = await Promise.all([bootstrapFromCookie(), bootstrapFromCookie()])

    expect(first).toBe(true)
    expect(second).toBe(true)
    expect(h.onBootstrap).toHaveBeenCalledTimes(1)
    expect(h.auth.setSession).toHaveBeenCalledTimes(1)
    expect(h.auth.setSession).toHaveBeenCalledWith(expect.objectContaining({
      accessToken: 'access-rotated',
      refreshToken: '',
    }))
    expect(sessionState.value?.user).toEqual({ uid: 'uid-1', name: '云游者' })
    expect(await setServerSession()).toBe(true)
    expect(h.onLogin).not.toHaveBeenCalled()
  })

  it('skips redundant /api/session/login, wipes in-memory refreshToken after sealing, and clears serverSession on logout', async () => {
    h.auth.getSession.mockResolvedValue({
      data: { session: { access_token: 'a1', refresh_token: 'r1', expires_at: 1_800_000_000_000 } },
      error: null,
    })
    h.onLogin.mockResolvedValue({
      ok: true,
      user: { uid: 'uid-1', name: 'Tester' },
      loggedInAt: 1700000000000,
    })
    h.onLogout.mockResolvedValue({ ok: true })

    const { setServerSession, clearServerSession } = useServerSession()

    expect(await setServerSession()).toBe(true)
    expect(h.auth.setSession).toHaveBeenCalledWith(expect.objectContaining({
      accessToken: 'a1',
      refreshToken: '',
      userId: 'uid-1',
    }))
    expect(await setServerSession()).toBe(true)
    expect(h.onLogin).toHaveBeenCalledTimes(1)

    await clearServerSession()
    expect(sessionState.value).toBeNull()
    expect(h.onLogout).toHaveBeenCalledTimes(1)
  })

  it('seals httpOnly cookie before flipping isAuthenticated so post-login redirect cannot abort /api/session/login', async () => {
    const events: string[] = []
    const loginDeferred = createDeferred<{ ok: true, user: { uid: string, name: string }, loggedInAt: number }>()

    h.auth.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'access-new',
          refresh_token: 'refresh-new',
          expires_at: 1_800_000_000_000,
          user: { id: 'uid-2' },
        },
      },
      error: null,
    })
    h.userInfo = { sub: 'uid-2', name: 'Alice', email: null, phone_number: null, picture: null }
    h.onLogin.mockImplementation(() => {
      events.push('login:start')
      return loginDeferred.promise.then((res) => {
        events.push('login:done')
        return res
      })
    })

    const core = useTcbAuthCore()
    const stopWatch = watch(core.isAuthenticated, (authed) => {
      if (authed)
        events.push('redirect-triggered')
    })

    const fetchPromise = core.fetchUser()
    await vi.waitFor(() => expect(events).toEqual(['login:start']))
    expect(core.isAuthenticated.value).toBe(false)

    loginDeferred.resolve({
      ok: true,
      user: { uid: 'uid-2', name: 'Alice' },
      loggedInAt: 1700000000000,
    })
    await fetchPromise
    stopWatch()

    expect(events).toEqual(['login:start', 'login:done', 'redirect-triggered'])
    expect(core.user.value?.id).toBe('uid-2')
  })

  it('does not call bootstrapFromCookie when an active memory session already exists', async () => {
    h.auth.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'access-live',
          refresh_token: 'refresh-live',
          expires_at: 1_800_000_000_000,
          user: { id: 'uid-3' },
        },
      },
      error: null,
    })
    h.userInfo = { sub: 'uid-3', name: 'Bob', email: null, phone_number: null, picture: null }
    h.onLogin.mockResolvedValue({
      ok: true,
      user: { uid: 'uid-3', name: 'Bob' },
      loggedInAt: 1700000000000,
    })

    const core = useTcbAuthCore()
    await core.checkAuthStatus()

    expect(h.onBootstrap).not.toHaveBeenCalled()
    expect(h.onLogin).toHaveBeenCalledTimes(1)
    expect(core.user.value?.id).toBe('uid-3')
    expect(core.authReady.value).toBe(true)
  })

  it('skips /api/session/bootstrap in checkAuthStatus when serverSession confirms guest', async () => {
    readyState.value = false
    sessionState.value = null
    h.auth.getSession.mockResolvedValue({
      data: { session: null },
      error: { code: 'unauthenticated', message: 'credentials not found' },
    })

    const core = useTcbAuthCore()
    await core.checkAuthStatus()

    expect(h.fetchServerSession).toHaveBeenCalledTimes(1)
    expect(h.onBootstrap).not.toHaveBeenCalled()
    expect(core.user.value).toBeNull()
    expect(core.authReady.value).toBe(true)
  })

  it('restores session in auth.global middleware when authReady was set on a guest route and a cookie session exists', async () => {
    let sdkSession: { access_token: string, refresh_token: string, expires_at: number, user: { id: string } } | null = null
    sessionState.value = { user: { uid: 'uid-4', name: 'Restored' } }
    useState<boolean>('auth_ready').value = true
    useState<unknown>('auth_user').value = null

    h.auth.getSession.mockImplementation(async () => ({
      data: { session: sdkSession },
      error: null,
    }))
    h.auth.setSession.mockImplementation((next: { accessToken: string, refreshToken?: string, expiresAt?: number, userId?: string }) => {
      sdkSession = {
        access_token: next.accessToken,
        refresh_token: next.refreshToken !== undefined ? next.refreshToken : (sdkSession?.refresh_token || ''),
        expires_at: next.expiresAt ?? Date.now() + 3600_000,
        user: { id: next.userId || 'uid-4' },
      }
    })
    h.userInfo = { sub: 'uid-4', name: 'Restored', email: null, phone_number: null, picture: null }
    h.onBootstrap.mockResolvedValue({
      accessToken: 'access-4',
      expiresAt: Date.now() + 3600_000,
      user: { uid: 'uid-4', name: 'Restored' },
    })

    const result = await authMiddleware(
      { path: '/profile', fullPath: '/profile', query: {} } as never,
      { path: '/', fullPath: '/', query: {} } as never,
    )

    expect(result).toBeUndefined()
    expect(h.navigateTo).not.toHaveBeenCalled()
    expect(h.onLogin).not.toHaveBeenCalled()
    expect((useState<{ id?: string } | null>('auth_user').value)?.id).toBe('uid-4')
  })

  it('defers /api/_auth/session fetch in auth.global middleware on prerendered public routes while fetching on protected routes', async () => {
    const nuxtApp = useNuxtApp()
    const { serverRendered } = nuxtApp.payload
    const hydrating = nuxtApp.isHydrating
    nuxtApp.payload.serverRendered = true
    nuxtApp.isHydrating = true
    nuxtApp.payload.prerenderedAt = Date.now()
    readyState.value = false
    useState<boolean>('auth_ready').value = false

    const publicResult = await authMiddleware(
      { path: '/', fullPath: '/', query: {} } as never,
      { path: '/', fullPath: '/', query: {} } as never,
    )

    expect(publicResult).toBeUndefined()
    expect(h.fetchServerSession).not.toHaveBeenCalled()
    expect(useState<boolean>('auth_ready').value).toBe(false)

    nuxtApp.payload.serverRendered = serverRendered
    nuxtApp.isHydrating = hydrating
    const protectedResult = await authMiddleware(
      { path: '/profile', fullPath: '/profile', query: {} } as never,
      { path: '/', fullPath: '/', query: {} } as never,
    )

    expect(h.fetchServerSession).toHaveBeenCalledTimes(1)
    expect(protectedResult).toEqual({
      path: '/login',
      query: { redirect: '/profile' },
    })
  })

  it('does not resurrect user or cached serverSession when logout runs during an in-flight fetchUser seal', async () => {
    const loginDeferred = createDeferred<{ ok: true, user: { uid: string, name: string }, loggedInAt: number }>()
    let sdkSession: { access_token: string, refresh_token: string, expires_at: number, user: { id: string } } | null = {
      access_token: 'access-5',
      refresh_token: 'refresh-5',
      expires_at: 1_800_000_000_000,
      user: { id: 'uid-5' },
    }
    const order: string[] = []

    h.auth.getSession.mockImplementation(async () => ({ data: { session: sdkSession }, error: null }))
    h.userInfo = { sub: 'uid-5', name: 'Alice', email: null, phone_number: null, picture: null }
    h.auth.clearSession.mockImplementation(() => {
      sdkSession = null
      order.push('client:clear')
    })
    h.onLogin.mockImplementation(() => {
      order.push('api:login:start')
      return loginDeferred.promise
    })
    h.onLogout.mockImplementation(async () => {
      order.push('api:logout')
      return { ok: true }
    })

    const core = useTcbAuthCore()
    core.user.value = { id: 'uid-5', login: 'alice', nickname: 'Alice' } as never

    const fetchPromise = core.fetchUser()
    await vi.waitFor(() => expect(order).toContain('api:login:start'))

    const logoutPromise = core.logout()
    await vi.waitFor(() => expect(order).toContain('client:clear'))
    expect(core.isAuthenticated.value).toBe(false)

    loginDeferred.resolve({
      ok: true,
      user: { uid: 'uid-5', name: 'Alice' },
      loggedInAt: 1700000000000,
    })

    await Promise.all([fetchPromise, logoutPromise])

    expect(core.isAuthenticated.value).toBe(false)
    expect(core.user.value).toBeNull()
    expect(sessionState.value).toBeNull()
    expect(sdkSession).toBeNull()
    expect(order.indexOf('api:logout')).toBeGreaterThan(order.indexOf('api:login:start'))
  })

  it('serializes slow logout before a subsequent re-login seal so late logout never wipes the new cookie', async () => {
    const logoutDeferred = createDeferred<{ ok: boolean }>()
    const order: string[] = []
    let currentSession: { access_token: string, refresh_token: string, expires_at: number, user: { id: string } } | null = {
      access_token: 'access-old',
      refresh_token: 'refresh-old',
      expires_at: 1_800_000_000_000,
      user: { id: 'uid-7' },
    }

    h.auth.getSession.mockImplementation(async () => ({ data: { session: currentSession }, error: null }))
    h.userInfo = { sub: 'uid-7', name: 'Henry', email: null, phone_number: null, picture: null }
    h.auth.clearSession.mockImplementation(() => {
      currentSession = null
    })
    h.onLogout.mockImplementation(() => {
      order.push('logout:start')
      return logoutDeferred.promise.then((res) => {
        order.push('logout:done')
        return res
      })
    })
    h.onLogin.mockImplementation(() => {
      order.push('login:seal')
      return Promise.resolve({
        ok: true,
        user: { uid: 'uid-7', name: 'Henry' },
        loggedInAt: 1700000000001,
      })
    })

    const core = useTcbAuthCore()
    core.user.value = { id: 'uid-7', login: 'henry', nickname: 'Henry' } as never

    const logoutPromise = core.logout()
    await vi.waitFor(() => expect(order).toEqual(['logout:start']))

    currentSession = {
      access_token: 'access-relogin',
      refresh_token: 'refresh-relogin',
      expires_at: 1_800_000_000_000,
      user: { id: 'uid-7' },
    }
    const reloginPromise = core.fetchUser()

    await Promise.resolve()
    await Promise.resolve()
    expect(order).toEqual(['logout:start'])

    logoutDeferred.resolve({ ok: true })
    await Promise.all([logoutPromise, reloginPromise])

    expect(order).toEqual(['logout:start', 'logout:done', 'login:seal'])
    expect(h.auth.redirectToLogout).not.toHaveBeenCalled()
    expect(core.isAuthenticated.value).toBe(true)
    expect(sessionState.value?.user).toEqual({ uid: 'uid-7', name: 'Henry' })
  })

  it('bounds stalled /api/session/login requests with a timeout so user fetch never hangs indefinitely', async () => {
    vi.useFakeTimers()
    try {
      const neverSettling = new Promise<never>(() => {})
      h.auth.getSession.mockResolvedValue({
        data: {
          session: {
            access_token: 'access-stalled',
            refresh_token: 'refresh-stalled',
            expires_at: 1_800_000_000_000,
            user: { id: 'uid-8' },
          },
        },
        error: null,
      })
      h.userInfo = { sub: 'uid-8', name: 'Ivy', email: null, phone_number: null, picture: null }
      h.onLogin.mockImplementation(() => neverSettling)
      h.onLogout.mockResolvedValue({ ok: true })

      const core = useTcbAuthCore()
      const fetchPromise = core.fetchUser()

      await vi.advanceTimersByTimeAsync(5_100)
      const fetched = await fetchPromise

      expect(fetched?.id).toBe('uid-8')
      expect(core.isAuthenticated.value).toBe(true)
    }
    finally {
      vi.useRealTimers()
    }
  })

  it('fetches account access and profile in parallel and never seeds public data from OIDC', async () => {
    const userinfoDeferred = createDeferred<Record<string, unknown>>()
    const started: string[] = []

    h.auth.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'access-parallel',
          refresh_token: '',
          expires_at: 1_800_000_000_000,
          user: { id: 'uid-9' },
        },
      },
      error: null,
    })
    h.refreshAccountAccess.mockImplementationOnce(async () => {
      started.push('access')
      return { restricted: false }
    })
    h.getProfile.mockImplementationOnce(async () => {
      started.push('profile')
      return null
    })
    vi.mocked(fetchOidcUserInfo).mockImplementationOnce(() => {
      started.push('userinfo')
      return userinfoDeferred.promise as never
    })

    const core = useTcbAuthCore()
    const fetchPromise = core.fetchUser()

    await vi.waitFor(() => expect(started).toContain('userinfo'))
    expect(started).toEqual(expect.arrayContaining(['access', 'profile', 'userinfo']))

    userinfoDeferred.resolve({ sub: 'uid-9', name: 'ParallelUser', email: null, phone_number: null, picture: null })
    const fetched = await fetchPromise

    expect(fetched?.id).toBe('uid-9')
    expect(fetched?.nickname).toBeUndefined()
    expect(core.needsOnboarding.value).toBe(true)
    expect(h.upsertMyProfile).not.toHaveBeenCalled()
  })

  it.each([
    { nickname: '云游者_uymn', isDefaultNickname: true, login: null, onboarding: true },
    { nickname: '云游者_uymn', isDefaultNickname: true, login: 'alice', onboarding: false },
    { nickname: '云游者_abcd', isDefaultNickname: false, login: null, onboarding: false },
    { nickname: '小云', isDefaultNickname: false, login: null, onboarding: false },
  ])('uses the server nickname without writing it back, onboarding=$onboarding ($nickname)', async ({ nickname, isDefaultNickname, login, onboarding }) => {
    h.auth.getSession.mockResolvedValue({
      data: { session: { access_token: 'access-default', user: { id: 'u1' } } },
      error: null,
    })
    h.userInfo = { sub: 'u1', name: '用户1234', picture: 'https://assets.yunle.fun/avatars/old.webp' }
    h.getProfile.mockResolvedValueOnce({ userId: 'u1', login, nickname, isDefaultNickname, avatar: null })
    const core = useTcbAuthCore()
    const fetched = await core.fetchUser()
    expect(fetched?.nickname).toBe(nickname)
    expect(fetched?.avatar).toBeFalsy()
    expect(core.needsOnboarding.value).toBe(onboarding)
    expect(h.upsertMyProfile).not.toHaveBeenCalled()
  })

  it('does not revive a deleted avatar or overwrite a newer nickname with OIDC values', async () => {
    h.auth.getSession.mockResolvedValue({
      data: { session: { access_token: 'access-profile', user: { id: 'uid-9' } } },
      error: null,
    })
    h.userInfo = { sub: 'uid-9', name: '旧昵称', picture: 'https://assets.yunle.fun/avatars/stale.webp' }
    h.getProfile.mockResolvedValueOnce({ userId: 'uid-9', login: 'alice', nickname: '新昵称', avatar: null })
    const core = useTcbAuthCore()
    const fetched = await core.fetchUser()
    expect(fetched?.nickname).toBe('新昵称')
    expect(fetched?.avatar).toBeFalsy()
    expect(h.upsertMyProfile).not.toHaveBeenCalled()
  })

  it('skips upsertMyProfile and onboarding when getProfile throws a non-404 error', async () => {
    h.auth.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'access-err',
          refresh_token: '',
          expires_at: 1_800_000_000_000,
          user: { id: 'uid-10' },
        },
      },
      error: null,
    })
    h.userInfo = { sub: 'uid-10', name: '旧昵称', picture: 'https://assets.yunle.fun/avatars/stale.webp' }
    h.getProfile.mockRejectedValueOnce(new Error('network error'))

    const core = useTcbAuthCore()
    const fetched = await core.fetchUser()

    expect(fetched?.id).toBe('uid-10')
    expect(fetched?.login).toBeNull()
    expect(fetched?.nickname).toBeUndefined()
    expect(fetched?.avatar).toBeFalsy()
    expect(core.profileLoadFailed.value).toBe(true)
    expect(h.upsertMyProfile).not.toHaveBeenCalled()
    expect(core.needsOnboarding.value).toBe(false)
  })

  it('preserves an already-loaded finalized login and avoids profileLoadFailed when a later fetchUser fails', async () => {
    h.auth.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'access-yun',
          refresh_token: '',
          expires_at: 1_800_000_000_000,
          user: { id: 'uid-yun' },
        },
      },
      error: null,
    })
    h.userInfo = { sub: 'uid-yun', name: '云游君', email: null, phone_number: null, picture: null }

    const core = useTcbAuthCore()
    core.user.value = {
      id: 'uid-yun',
      login: 'yunyoujun',
      email: null,
      phone: null,
      nickname: '云游君',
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
    h.getProfile.mockRejectedValueOnce(new Error('network error'))

    const fetched = await core.fetchUser()

    expect(fetched?.login).toBe('yunyoujun')
    expect(core.profileLoadFailed.value).toBe(false)
    expect(h.upsertMyProfile).not.toHaveBeenCalled()
  })

  it('consumes and deletes window.__YLF_BOOTSTRAP_PROMISE__ without a duplicate /api/session/bootstrap fetch', async () => {
    const win = window as Window & { __YLF_BOOTSTRAP_PROMISE__?: Promise<Record<string, unknown> | null> }
    win.__YLF_BOOTSTRAP_PROMISE__ = Promise.resolve({
      accessToken: 'access-early',
      expiresAt: Date.now() + 3600_000,
      user: { uid: 'uid-early', name: 'Early' },
      loggedInAt: 1700000000000,
    })

    const { bootstrapFromCookie } = useServerSession()
    const ok = await bootstrapFromCookie()

    expect(ok).toBe(true)
    expect(h.onBootstrap).not.toHaveBeenCalled()
    expect(win.__YLF_BOOTSTRAP_PROMISE__).toBeUndefined()
    expect(h.auth.setSession).toHaveBeenCalledWith(expect.objectContaining({
      accessToken: 'access-early',
      refreshToken: '',
      userId: 'uid-early',
    }))
    expect(sessionState.value?.user).toEqual({ uid: 'uid-early', name: 'Early' })
  })
})
