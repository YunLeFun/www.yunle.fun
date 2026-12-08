// @vitest-environment nuxt
import type { VueWrapper } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useState } from '#imports'
import LoginPage from '../../app/pages/login.vue'
import SignupPage from '../../app/pages/signup.vue'

const h = vi.hoisted(() => ({ state: {} as Record<string, any> }))

mockNuxtImport('useTcbAuth', () => () => h.state.auth)
mockNuxtImport('useAppToast', () => () => ({ add: h.state.toast }))

const wrappers: VueWrapper[] = []

async function mount(route = '/login') {
  const wrapper = await mountSuspended(LoginPage, {
    route,
    global: {
      stubs: {
        Icon: true,
        AuthEntryBanner: true,
      },
    },
  })
  wrappers.push(wrapper)
  await flushPromises()
  return wrapper
}

describe('login interface', () => {
  beforeEach(() => {
    useState<{ id?: string } | null>('auth_user', () => null).value = null
    h.state.toast = vi.fn()
    h.state.auth = {
      loading: ref(false),
      isAuthenticated: ref(false),
      startLogin: vi.fn().mockResolvedValue(undefined),
    }
  })

  afterEach(() => {
    for (const wrapper of wrappers.splice(0))
      wrapper.unmount()
  })

  it('renders the YunLeFun ID OIDC entry and initiates PKCE login on click', async () => {
    const wrapper = await mount('/login?redirect=/wallet')

    expect(wrapper.find('[data-testid="oidc-login-entry"]').exists()).toBe(true)
    const loginButton = wrapper.get('[data-testid="oidc-login-button"]')
    expect(loginButton.text()).toContain('前往 YunLeFun ID 登录')

    await loginButton.trigger('click')
    await flushPromises()

    expect(h.state.auth.startLogin).toHaveBeenCalledExactlyOnceWith({ redirect: '/wallet' })
  })

  it('prevents duplicate OIDC redirects while login redirect is already pending', async () => {
    let finishLogin!: () => void
    h.state.auth.startLogin.mockImplementation(() => new Promise<void>((resolve) => {
      finishLogin = resolve
    }))

    const wrapper = await mount()
    const loginButton = wrapper.get('[data-testid="oidc-login-button"]')
    await loginButton.trigger('click')
    expect(loginButton.attributes('disabled')).toBeDefined()
    expect(h.state.auth.startLogin).toHaveBeenCalledTimes(1)

    await loginButton.trigger('click')
    expect(h.state.auth.startLogin).toHaveBeenCalledTimes(1)

    finishLogin()
    await flushPromises()
  })

  it('preserves safe redirect destination on signup link', async () => {
    const wrapper = await mount('/login?redirect=/wallet')

    expect(wrapper.text()).toContain('登录')
    expect(wrapper.text()).toContain('前往 YunLeFun ID 登录')
    expect(wrapper.get('a[href^="/signup"]').attributes('href')).toBe('/signup?redirect=/wallet')
  })

  it('surfaces an error toast and re-enables the entry button if PKCE start fails', async () => {
    h.state.auth.startLogin.mockRejectedValueOnce(new Error('WebCrypto unavailable'))
    const wrapper = await mount()
    const loginButton = wrapper.get('[data-testid="oidc-login-button"]')

    await loginButton.trigger('click')
    await flushPromises()

    expect(h.state.toast).toHaveBeenCalledWith(expect.objectContaining({
      title: '无法跳转登录页',
      description: 'WebCrypto unavailable',
      color: 'error',
    }))
    expect(loginButton.attributes('disabled')).toBeUndefined()
  })

  it('passes screenHint=signup and preserves redirect from /signup', async () => {
    const wrapper = await mountSuspended(SignupPage, {
      route: '/signup?redirect=/wallet',
      global: {
        stubs: {
          Icon: true,
          AuthEntryBanner: true,
        },
      },
    })
    wrappers.push(wrapper)
    await flushPromises()

    const signupBtn = wrapper.get('[data-testid="oidc-signup-button"]')
    await signupBtn.trigger('click')
    await flushPromises()

    expect(h.state.auth.startLogin).toHaveBeenCalledExactlyOnceWith({
      redirect: '/wallet',
      screenHint: 'signup',
    })
  })
})
