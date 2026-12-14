// @vitest-environment nuxt
import type { VueWrapper } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import CallbackPage from '../../app/pages/auth/callback.vue'

const h = vi.hoisted(() => ({ state: {} as Record<string, any> }))

mockNuxtImport('useYunleAuthClient', () => () => h.state.authClient)
mockNuxtImport('useTcbAuth', () => () => h.state.authSession)
mockNuxtImport('useAppToast', () => () => ({ add: h.state.toastAdd }))

vi.mock('~/composables/auth/useAcquisition', () => ({
  useAuthAcquisition: () => ({ recordAfterOAuthAuthentication: h.state.recordAcquisition }),
}))

let wrapper: VueWrapper | undefined

async function mount(route = '/auth/callback?code=oidc-code&state=oidc-state-1') {
  wrapper = await mountSuspended(CallbackPage, {
    route,
    global: {
      stubs: {
        Icon: true,
        AppButton: { template: '<button><slot /></button>' },
      },
    },
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  h.state.timeout = vi.spyOn(globalThis, 'setTimeout')
  localStorage.clear()
  sessionStorage.clear()
  window.history.replaceState({}, '', '/auth/callback?code=oidc-code&state=oidc-state-1')
  h.state.router = useRouter()
  vi.spyOn(h.state.router, 'push').mockResolvedValue(undefined)
  vi.spyOn(h.state.router, 'replace').mockResolvedValue(undefined)
  h.state.toastAdd = vi.fn()
  h.state.recordAcquisition = vi.fn().mockResolvedValue(undefined)
  h.state.authClient = {
    consumeErrorFlow: vi.fn().mockReturnValue(null),
  }
  h.state.completeCallback = vi.fn().mockResolvedValue({ redirect: '/profile' })
  h.state.authSession = {
    completeCallback: h.state.completeCallback,
    fetchUser: vi.fn().mockResolvedValue(undefined),
    isAuthenticated: ref(true),
    user: ref({ id: 'user-a', nickname: '云游者' }),
  }
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  for (const result of h.state.timeout.mock.results) {
    if (result.type === 'return')
      clearTimeout(result.value)
  }
  vi.restoreAllMocks()
  window.history.replaceState({}, '', '/')
})

describe('oidc callback completion', () => {
  it('exposes indeterminate progress while waiting for OIDC token exchange', async () => {
    let finishExchange!: (value: { redirect: string }) => void
    h.state.completeCallback.mockReturnValue(new Promise((resolve) => {
      finishExchange = resolve
    }))
    const page = await mount()

    expect(page.find('[role="status"][aria-live="polite"]').exists()).toBe(true)
    const progress = page.find('[role="progressbar"]')
    expect(progress.exists()).toBe(true)
    expect(progress.attributes('data-state')).toBe('loading')
    expect(h.state.router.replace).not.toHaveBeenCalledWith('/profile')

    finishExchange({ redirect: '/profile' })
    await flushPromises()
    expect(h.state.router.replace).toHaveBeenLastCalledWith('/profile')
  })

  it('completes OIDC callback, restores user profile, records acquisition, and redirects cleanly', async () => {
    const redirect = '/wallet?tab=coins'
    h.state.completeCallback.mockResolvedValue({ redirect })
    await mount()

    expect(h.state.completeCallback).toHaveBeenCalledExactlyOnceWith({
      code: 'oidc-code',
      state: 'oidc-state-1',
      onRedirect: expect.any(Function),
      signal: expect.any(AbortSignal),
    })
    expect(h.state.authSession.fetchUser).toHaveBeenCalledOnce()
    expect(h.state.recordAcquisition).toHaveBeenCalledWith('unknown', 'user-a', 'oidc-state-1')
    expect(h.state.router.replace).toHaveBeenLastCalledWith(redirect)
  })

  it('keeps failed callback feedback visible before returning to login', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    h.state.completeCallback.mockRejectedValue(new Error('invalid code'))
    const page = await mount()

    expect(page.text()).toContain('授权码已失效，请重新发起授权')
    expect(page.text()).toContain('即将返回登录页面')
    expect(h.state.toastAdd).toHaveBeenCalledWith(expect.objectContaining({ title: '登录失败' }))
    expect(h.state.router.replace).not.toHaveBeenCalledWith('/profile')

    const redirectTimer = h.state.timeout.mock.calls.find(([, delay]: [unknown, number]) => delay === 3000)
    expect(redirectTimer).toBeDefined()
    redirectTimer[0]()
    expect(h.state.router.replace).toHaveBeenLastCalledWith('/login')
  })

  it('does not navigate before the restored user is verified', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    h.state.authSession.isAuthenticated.value = false
    h.state.authSession.user.value = null
    const page = await mount()

    expect(page.text()).toContain('未能获取用户信息，请重试')
    expect(h.state.recordAcquisition).not.toHaveBeenCalled()
    expect(h.state.router.replace).not.toHaveBeenCalledWith('/profile')
  })

  it('silently falls back to the origin path without error UI on prompt=none login_required', async () => {
    window.history.replaceState({}, '', '/auth/callback?error=login_required&state=silent-state-1')
    h.state.authClient.consumeErrorFlow.mockReturnValue({ silent: true, redirect: '/explore?tab=latest' })

    await mount('/auth/callback?error=login_required&state=silent-state-1')

    expect(h.state.authClient.consumeErrorFlow).toHaveBeenCalledExactlyOnceWith('silent-state-1')
    expect(h.state.router.replace).toHaveBeenLastCalledWith('/explore?tab=latest')
    expect(h.state.toastAdd).not.toHaveBeenCalled()
    expect(h.state.completeCallback).not.toHaveBeenCalled()
  })

  it('suppresses the welcome toast when completing a silent prompt=none login', async () => {
    h.state.completeCallback.mockResolvedValue({ redirect: '/wallet', silent: true })

    await mount()

    expect(h.state.toastAdd).not.toHaveBeenCalled()
    expect(h.state.router.replace).toHaveBeenLastCalledWith('/wallet')
  })

  it('never leaks raw provider error_description and preserves signup retry destination', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    window.history.replaceState({}, '', '/auth/callback?error=access_denied&error_description=RAW_PROVIDER_SECRET_DETAIL&state=signup-state-1')
    h.state.authClient.consumeErrorFlow = vi.fn().mockReturnValue({
      redirect: '/wallet',
      silent: false,
      screenHint: 'signup',
    })

    const page = await mount('/auth/callback?error=access_denied&error_description=RAW_PROVIDER_SECRET_DETAIL&state=signup-state-1')

    expect(page.text()).toContain('您已取消登录授权，请重新尝试')
    expect(page.text()).not.toContain('RAW_PROVIDER_SECRET_DETAIL')
    expect(page.text()).toContain('即将返回注册页面')
    expect(h.state.toastAdd).toHaveBeenCalledWith(expect.objectContaining({
      title: '登录失败',
      description: '您已取消登录授权，请重新尝试',
    }))

    await page.get('[data-testid="oidc-retry-button"]').trigger('click')
    expect(h.state.router.replace).toHaveBeenLastCalledWith('/signup?redirect=%2Fwallet')
  })

  it('consumes interactive login_required once and keeps the fragment on the signup retry', async () => {
    const path = '/auth/callback?error=login_required&state=interactive'
    window.history.replaceState({}, '', path)
    h.state.authClient.consumeErrorFlow.mockReturnValueOnce({
      silent: false,
      screenHint: 'signup',
      redirect: '/account-status?redirect=%2Fclaim%23%2541',
    })
    const page = await mount(path)
    await page.get('[data-testid="oidc-retry-button"]').trigger('click')
    expect(h.state.authClient.consumeErrorFlow).toHaveBeenCalledExactlyOnceWith('interactive')
    expect(h.state.router.replace).toHaveBeenLastCalledWith({
      path: '/signup',
      query: { redirect: '/claim' },
      hash: '#A',
      state: { ylfRawHash: '#%41' },
    })
  })

  it('keeps the consumed return target on exchange failure and ignores late completion after unmount', async () => {
    h.state.completeCallback.mockImplementationOnce(({ onRedirect }: { onRedirect: (url: string) => void }) => {
      onRedirect('/#%41')
      throw new Error('internal failure')
    })
    const page = await mount()
    await page.get('[data-testid="oidc-retry-button"]').trigger('click')
    expect(h.state.router.replace).toHaveBeenLastCalledWith(expect.objectContaining({ path: '/login', state: { ylfRawHash: '#%41' } }))
    page.unmount()
    let reject!: (error: Error) => void
    h.state.completeCallback.mockReturnValueOnce(new Promise((_resolve, fail) => {
      reject = fail
    }))
    const later = await mount()
    later.unmount()
    wrapper = undefined
    h.state.toastAdd.mockClear()
    reject(new Error('late failure'))
    await flushPromises()
    expect(h.state.toastAdd).not.toHaveBeenCalled()
    expect(h.state.completeCallback.mock.lastCall[0].signal.aborted).toBe(true)
  })
})
