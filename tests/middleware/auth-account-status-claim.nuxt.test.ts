// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { clearNuxtState, useNuxtApp, useRouter, useRuntimeConfig, useState } from '#imports'
import authMiddleware from '../../app/middleware/auth.global'
import AccountStatusPage from '../../app/pages/account-status.vue'
import LoginPage from '../../app/pages/login.vue'
import sessionPlugin from '../../app/plugins/session.client'
import { authLink } from '../../app/utils/authRoutes'

const h = vi.hoisted(() => ({
  authenticated: true,
  authReady: true,
  user: { id: 'u1' } as { id: string } | null,
  access: { state: 'admin_banned', restricted: true } as { state: string, restricted: boolean },
  refreshAccountAccess: vi.fn(),
  navigateTo: vi.fn((to: unknown) => to),
  replace: vi.fn(async () => {}),
  currentRoute: null as Record<string, unknown> | null,
  startLogin: vi.fn(),
  bootstrapFromCookie: vi.fn(async () => false),
  navigateAfterAuth: vi.fn(),
  checkAuthStatus: vi.fn(async () => {}),
}))

mockNuxtImport('useAccountAccess', () => () => ({
  access: { __v_isRef: true, get value() { return h.access } },
  loading: ref(false),
  refresh: h.refreshAccountAccess,
  recoverAccount: vi.fn(),
  clear: vi.fn(),
}))

mockNuxtImport('useTcbAuth', () => () => ({
  startLogin: h.startLogin,
  logout: vi.fn(),
  loading: ref(false),
  user: { __v_isRef: true, get value() { return h.user } },
  isAuthenticated: { __v_isRef: true, get value() { return h.authenticated } },
}))

mockNuxtImport('useRoute', () => () => h.currentRoute ?? useRouter().currentRoute.value)

mockNuxtImport('navigateTo', () => h.navigateTo)

vi.mock('~/utils/authNavigation', () => ({
  navigateAfterAuth: (...args: unknown[]) => h.navigateAfterAuth(...args),
}))

vi.mock('~/composables/auth/useAuthSession', () => ({
  useTcbAuthSession: () => ({
    authReady: { __v_isRef: true, get value() { return h.authReady } },
    user: { __v_isRef: true, get value() { return h.user } },
    isAuthenticated: { __v_isRef: true, get value() { return h.authenticated } },
    checkAuthStatus: h.checkAuthStatus,
  }),
}))

vi.mock('~/composables/auth/useServerSession', () => ({
  useServerSession: () => ({
    bootstrapFromCookie: h.bootstrapFromCookie,
  }),
}))

function toRoute(url: string) {
  return useRouter().resolve(url)
}

function signOut() {
  h.authenticated = false
  h.user = null
  useState('auth_user').value = null
}

async function prerender(url: string) {
  window.history.replaceState(window.history.state, '', url)
  h.currentRoute = { ...toRoute(url) }
  let mounted: (() => Promise<void>) | undefined
  await sessionPlugin({
    payload: { serverRendered: true, prerenderedAt: 12345 },
    hooks: {
      hookOnce(name: string, fn: () => Promise<void>) {
        if (name === 'app:suspense:resolve')
          mounted = fn
      },
    },
  } as never)
  expect(mounted).toBeTypeOf('function')
  const replace = vi.spyOn(useRouter(), 'replace').mockImplementation(h.replace)
  try {
    await mounted!()
  }
  finally {
    replace.mockRestore()
  }
}

describe('auth.global middleware claim fragment & trailing-slash handling', () => {
  beforeEach(() => {
    clearNuxtState()
    window.sessionStorage.clear()
    useRuntimeConfig().public.cookieSession = false
    useState<{ id?: string } | null>('auth_user').value = { id: 'u1' }
    h.authenticated = true
    h.authReady = true
    h.user = { id: 'u1' }
    h.access = { state: 'active', restricted: false }
    h.refreshAccountAccess.mockReset().mockResolvedValue({ state: 'active', restricted: false })
    h.bootstrapFromCookie.mockReset().mockResolvedValue(false)
    h.checkAuthStatus.mockReset().mockResolvedValue(undefined)
    h.navigateAfterAuth.mockClear()
    h.navigateTo.mockClear()
    h.replace.mockClear()
    h.currentRoute = null
    h.startLogin.mockReset()
  })

  afterEach(() => {
    window.history.replaceState(window.history.state, '', '/')
    vi.restoreAllMocks()
  })

  it('does not intercept trailing-slash /auth/callback/ when restricted', async () => {
    h.refreshAccountAccess.mockResolvedValueOnce({ state: 'admin_banned', restricted: true })
    const result = await authMiddleware(toRoute('/auth/callback/?code=c1&state=s1'), toRoute('/'))
    expect(result).toBeUndefined()
    expect(h.navigateTo).not.toHaveBeenCalled()
  })

  it('does not persist explicit fragments on guest /login mount or reuse abandoned claim fragments on later fragment-free login', async () => {
    h.authenticated = false
    h.user = null
    useState<{ id?: string } | null>('auth_user').value = null
    h.startLogin.mockClear()

    // 1. Visiting /login?redirect=...#tok must NOT pollute sessionStorage before user initiates OIDC.
    const abandonedWrapper = await mountSuspended(LoginPage, {
      route: '/login?redirect=%2Faccount-status%3Fredirect%3D%252Fclaim%2523legacy-tok',
    })
    expect(window.sessionStorage.getItem('ylf_account_status_return_hash')).toBeNull()
    expect(abandonedWrapper.find('a[href^="/signup"]').attributes('href')).toBe('/signup?redirect=%2Fclaim#legacy-tok')
    abandonedWrapper.unmount()

    // 2. A later fragment-free /login?redirect=/claim must NOT inherit the abandoned #legacy-tok.
    const cleanWrapper = await mountSuspended(LoginPage, {
      route: '/login?redirect=%2Fclaim',
    })
    await cleanWrapper.get('[data-testid="oidc-login-button"]').trigger('click')
    expect(h.startLogin).toHaveBeenCalledWith({ redirect: '/claim' })
    cleanWrapper.unmount()

    // 3. Initiating login from a hash-bearing /login forwards the fragment in the OIDC state target cleanly.
    h.startLogin.mockClear()
    const hashLoginWrapper = await mountSuspended(LoginPage, {
      route: '/login?redirect=%2Fclaim#explicit-tok',
    })
    await hashLoginWrapper.get('[data-testid="oidc-login-button"]').trigger('click')
    expect(h.startLogin).toHaveBeenCalledWith({ redirect: '/claim#explicit-tok' })
    hashLoginWrapper.unmount()
  })

  it('preserves %20 fragment encoding on /login -> /signup switch and active return without touching sessionStorage for guests', async () => {
    h.authenticated = false
    h.user = null
    useState<{ id?: string } | null>('auth_user').value = null

    const wrapper = await mountSuspended(LoginPage, {
      route: '/login#section%20two',
    })
    expect(wrapper.find('a[href^="/signup"]').attributes('href')).toBe('/signup#section%20two')
    expect(window.sessionStorage.getItem('ylf_account_status_return_hash')).toBeNull()
    wrapper.unmount()

    window.sessionStorage.clear()
    h.authenticated = true
    h.authReady = true
    h.user = { id: 'u1' }
    useState<{ id?: string } | null>('auth_user').value = { id: 'u1' }

    const activeWrapper = await mountSuspended(LoginPage, {
      route: '/login#section%20two',
    })
    expect(activeWrapper.find('a[href^="/signup"]').attributes('href')).toBe('/signup#section%20two')
    expect(h.navigateAfterAuth).toHaveBeenCalledWith(expect.anything(), expect.anything(), '/#section%20two')
    activeWrapper.unmount()
  })

  it.each([
    ['/login/?redirect=%2Fclaim%23old&redirect=%2Fother#new', '/claim', '#new'],
    ['/signup/?redirect=%2Faccount-status%3Fredirect%3D%252Fclaim%2523old#new', '/claim', '#new'],
    ['/login?redirect=%2Faccount-status%3Fredirect%3D%252Fclaim%2523old', '/claim', '#old'],
    ['/claim?source=mail#ticket', '/claim?source=mail', '#ticket'],
  ])('keeps the fragment outside the status query for %s', async (url, redirect, hash) => {
    h.refreshAccountAccess.mockResolvedValueOnce({ restricted: true })
    const result = await authMiddleware(toRoute(url), toRoute('/'))
    expect(result).toMatchObject({ path: '/account-status', query: { redirect }, hash })
    const target = await authMiddleware(toRoute(`/account-status/?redirect=${encodeURIComponent(redirect)}${hash}`), toRoute('/'))
    expect(target).toMatchObject({ path: '/claim', hash })
    expect(window.sessionStorage.getItem('ylf_account_status_return_hash')).toBeNull()
  })

  it('keeps canceled home re-login distinct from a new visit', async () => {
    const retry = authLink('/login', '/#section%20two')
    h.refreshAccountAccess.mockResolvedValueOnce({ restricted: true })
    const status = await authMiddleware(toRoute(retry), toRoute('/auth/callback'))
    expect(status).toMatchObject({ path: '/account-status', hash: '#section two' })
    expect(await authMiddleware(toRoute('/account-status#section%20two'), toRoute('/login')))
      .toMatchObject({ path: '/', state: { ylfRawHash: '#section%20two' } })
    expect(await authMiddleware(toRoute('/account-status'), toRoute('/login'))).toBe('/')
  })

  it('does not bind a later bare wallet login to an abandoned protected redirect', async () => {
    signOut()
    const first = await authMiddleware(toRoute('/wallet?asset=coin#abc'), toRoute('/'))
    expect(first).toMatchObject({ path: '/login', query: { redirect: '/wallet?asset=coin' }, hash: '#abc' })
    expect(await authMiddleware(toRoute('/wallet?asset=coin'), toRoute('/')))
      .toEqual({ path: '/login', query: { redirect: '/wallet?asset=coin' } })
    expect(window.sessionStorage.getItem('ylf_account_status_return_hash')).toBeNull()
  })

  it('runs the account guard on a client-only shell, even during hydration', async () => {
    const app = useNuxtApp()
    const { serverRendered, prerenderedAt } = app.payload
    const hydrating = app.isHydrating
    window.history.replaceState(window.history.state, '', '/account-status/?redirect=%2Fclaim')
    try {
      app.payload.serverRendered = false
      app.payload.prerenderedAt = 12345
      app.isHydrating = true
      useRuntimeConfig().public.cookieSession = true
      signOut()
      h.authReady = false
      h.bootstrapFromCookie.mockResolvedValueOnce(true)
      h.checkAuthStatus.mockImplementationOnce(async () => {
        h.authenticated = true
        h.user = { id: 'u1' }
        useState('auth_user').value = h.user
      })
      await sessionPlugin(app)
      const url = toRoute('/account-status/?redirect=%2Fclaim')
      h.refreshAccountAccess.mockResolvedValueOnce({ restricted: true })
      expect(await authMiddleware(url, toRoute('/'))).toBeUndefined()
      expect(h.bootstrapFromCookie).toHaveBeenCalledOnce()
      expect(h.checkAuthStatus).toHaveBeenCalledOnce()
      expect(h.refreshAccountAccess).toHaveBeenCalledWith('u1', true)
      signOut()
      h.authReady = true
      expect(await authMiddleware(url, toRoute('/'))).toEqual({ path: '/login', query: { redirect: '/claim' } })
    }
    finally {
      app.payload.serverRendered = serverRendered
      app.payload.prerenderedAt = prerenderedAt
      app.isHydrating = hydrating
    }
  })

  it('restores prerendered login after hydration and clears only the retired storage key', async () => {
    window.sessionStorage.setItem('ylf_account_status_return_hash', '{"path":"/claim","hash":"#stale"}')
    window.sessionStorage.setItem('ylf_oidc_pkce_v1', 'in-progress')
    useRuntimeConfig().public.cookieSession = true
    h.bootstrapFromCookie.mockResolvedValueOnce(true)
    await prerender('/login?redirect=%2Fclaim#%41')
    expect(h.checkAuthStatus).toHaveBeenCalledOnce()
    expect(h.replace).toHaveBeenCalledWith(expect.objectContaining({
      path: '/claim',
      hash: '#A',
      state: { ylfRawHash: '#%41' },
    }))
    expect(window.sessionStorage.getItem('ylf_account_status_return_hash')).toBeNull()
    expect(window.sessionStorage.getItem('ylf_oidc_pkce_v1')).toBe('in-progress')
  })

  it('handles guest, restricted and signed-out wallet hydration', async () => {
    useRuntimeConfig().public.cookieSession = true
    h.bootstrapFromCookie.mockResolvedValueOnce(true)
    h.refreshAccountAccess.mockResolvedValueOnce({ restricted: true })
    await prerender('/wallet/#%41')
    expect(h.replace).toHaveBeenCalledWith(expect.objectContaining({
      path: '/account-status',
      query: { redirect: '/wallet/' },
      state: { ylfRedirectHash: '#%41' },
    }))
    h.replace.mockClear()
    h.bootstrapFromCookie.mockResolvedValueOnce(true)
    h.refreshAccountAccess.mockImplementationOnce(async () => {
      signOut()
      return { restricted: true }
    })
    await prerender('/wallet/#logout')
    expect(h.replace).not.toHaveBeenCalled()
    expect(h.navigateTo).not.toHaveBeenCalled()
    await prerender('/wallet?asset=coin#guest')
    expect(h.replace).toHaveBeenCalledWith(expect.objectContaining({
      path: '/login',
      query: { redirect: '/wallet?asset=coin' },
      hash: '#guest',
    }))
  })

  it('does not redirect an older navigation after a callback has started', async () => {
    h.refreshAccountAccess.mockImplementationOnce(async () => {
      await authMiddleware(toRoute('/auth/callback?state=new'), toRoute('/'))
      return { restricted: true }
    })
    expect(await authMiddleware(toRoute('/wallet#old'), toRoute('/'))).toBeUndefined()
    expect(h.refreshAccountAccess).toHaveBeenCalledOnce()
    expect(h.navigateTo).not.toHaveBeenCalled()
  })

  it('does not approve another user with a stale active check', async () => {
    h.refreshAccountAccess.mockImplementationOnce(async () => {
      h.user = { id: 'u2' }
      return { restricted: false }
    })
    expect(await authMiddleware(toRoute('/wallet'), toRoute('/')))
      .toMatchObject({ path: '/account-status', query: { redirect: '/wallet' } })
  })

  it('does not navigate on logout during the status page mount check', async () => {
    h.access = { state: 'admin_banned', restricted: true }
    h.refreshAccountAccess.mockResolvedValueOnce(h.access).mockImplementationOnce(async () => {
      signOut()
      h.access = { state: 'active', restricted: false }
      return { state: 'unavailable', restricted: true }
    })
    const wrapper = await mountSuspended(AccountStatusPage, { route: '/account-status?redirect=%2Fclaim#keep' })
    expect(h.refreshAccountAccess).toHaveBeenNthCalledWith(2, 'u1', false)
    expect(h.navigateTo).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('uses the first redirect and outer hash on active login and switch link', async () => {
    const wrapper = await mountSuspended(LoginPage, {
      route: '/login?redirect=%2Fclaim%23old&redirect=%2Fother#new',
    })
    expect(wrapper.get('a[href^="/signup"]').attributes('href')).toBe('/signup?redirect=%2Fclaim#new')
    expect(h.navigateAfterAuth).toHaveBeenCalledWith(expect.anything(), expect.anything(), '/claim#new')
    wrapper.unmount()
  })
})
