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
  h.state.toastAdd = vi.fn()
  h.state.recordAcquisition = vi.fn().mockResolvedValue(undefined)
  h.state.authClient = {}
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
    expect(h.state.router.push).not.toHaveBeenCalled()

    finishExchange({ redirect: '/profile' })
    await flushPromises()
    expect(h.state.router.push).toHaveBeenCalledExactlyOnceWith('/profile')
  })

  it('completes OIDC callback, restores user profile, records acquisition, and redirects cleanly', async () => {
    const redirect = '/auth/sso?client_id=cms-web&nonce=test'
    h.state.completeCallback.mockResolvedValue({ redirect })
    await mount()

    expect(h.state.completeCallback).toHaveBeenCalledExactlyOnceWith({
      code: 'oidc-code',
      state: 'oidc-state-1',
    })
    expect(h.state.authSession.fetchUser).toHaveBeenCalledOnce()
    expect(h.state.recordAcquisition).toHaveBeenCalledWith('unknown', 'user-a', 'oidc-state-1')
    expect(h.state.router.push).toHaveBeenCalledExactlyOnceWith(redirect)
  })

  it('keeps failed callback feedback visible before returning to login', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    h.state.completeCallback.mockRejectedValue(new Error('invalid code'))
    const page = await mount()

    expect(page.text()).toContain('授权码已失效，请重新发起授权')
    expect(page.text()).toContain('即将返回登录页面')
    expect(h.state.toastAdd).toHaveBeenCalledWith(expect.objectContaining({ title: '登录失败' }))
    expect(h.state.router.push).not.toHaveBeenCalled()

    const redirectTimer = h.state.timeout.mock.calls.find(([, delay]: [unknown, number]) => delay === 3000)
    expect(redirectTimer).toBeDefined()
    redirectTimer[0]()
    expect(h.state.router.push).toHaveBeenCalledExactlyOnceWith('/login')
  })

  it('does not navigate before the restored user is verified', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    h.state.authSession.isAuthenticated.value = false
    h.state.authSession.user.value = null
    const page = await mount()

    expect(page.text()).toContain('未能获取用户信息，请重试')
    expect(h.state.recordAcquisition).not.toHaveBeenCalled()
    expect(h.state.router.push).not.toHaveBeenCalled()
  })
})
