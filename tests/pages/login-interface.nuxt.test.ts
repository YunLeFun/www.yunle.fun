// @vitest-environment nuxt
import type { VueWrapper } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useRuntimeConfig, useState } from '#imports'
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
    expect(wrapper.get('h1').text()).toBe('登录云乐坊')
    expect(wrapper.get('.auth-pass__flight').attributes('aria-hidden')).toBe('true')
    const host = new URL(useRuntimeConfig().public.authOrigin || 'https://auth.yunle.fun').host
    expect(wrapper.get('.auth-pass__notice bdi').text()).toBe(host)
    expect(wrapper.text()).toContain('登录后前往钱包')
    const loginButton = wrapper.get('[data-testid="oidc-login-button"]')
    expect(loginButton.text()).toContain('前往 YunLeFun ID 登录')
    expect(loginButton.attributes('aria-describedby')).toBe(wrapper.get('.auth-pass__notice').attributes('id'))

    await loginButton.trigger('click')
    await flushPromises()

    expect(h.state.auth.startLogin).toHaveBeenCalledExactlyOnceWith({ redirect: '/wallet' })
  })

  it('keeps the complete device code separate from the decorative flight', async () => {
    const redirect = '/link?code=ABCD-EFGH'
    const wrapper = await mount(`/login?redirect=${encodeURIComponent(redirect)}`)
    expect(wrapper.get('h1').text()).toBe('登录以授权桌面应用')
    expect(wrapper.get('code').text()).toBe('ABCD-EFGH')
    expect(wrapper.get('code').attributes('aria-label')).toBe('设备码 A B C D - E F G H')
    expect(wrapper.get('[data-testid="oidc-login-button"]').text()).toContain('登录并继续')
    await wrapper.get('[data-testid="oidc-login-button"]').trigger('click')
    expect(h.state.auth.startLogin).toHaveBeenCalledExactlyOnceWith({ redirect })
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
    expect(loginButton.attributes('aria-busy')).toBe('true')
    expect(loginButton.get('[aria-live="polite"]').text()).toContain('正在前往 YunLeFun ID')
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
    expect(wrapper.get('a[href^="/signup"]').attributes('href')).toBe('/signup?redirect=%2Fwallet')
  })

  it('surfaces an error toast and re-enables the entry button if PKCE start fails', async () => {
    h.state.auth.startLogin.mockRejectedValueOnce(new Error('WebCrypto unavailable'))
    const wrapper = await mount()
    const loginButton = wrapper.get('[data-testid="oidc-login-button"]')

    await loginButton.trigger('click')
    await flushPromises()

    expect(h.state.toast).toHaveBeenCalledWith(expect.objectContaining({
      title: '无法跳转登录页',
      description: '请稍后重试',
      color: 'error',
    }))
    expect(loginButton.attributes('disabled')).toBeUndefined()
    expect(loginButton.attributes('aria-busy')).toBeUndefined()
    expect(loginButton.text()).toBe('前往 YunLeFun ID 登录')
  })

  it('passes screenHint=signup and preserves redirect from /signup', async () => {
    const wrapper = await mountSuspended(SignupPage, {
      route: '/signup?redirect=/wallet',
      global: {
        stubs: {
          Icon: true,
        },
      },
    })
    wrappers.push(wrapper)
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('创建 YunLeFun ID')
    expect(wrapper.get('a[href^="/login"]').attributes('href')).toBe('/login?redirect=%2Fwallet')
    expect(wrapper.text()).toContain('登录后前往钱包')
    const signupBtn = wrapper.get('[data-testid="oidc-signup-button"]')
    expect(signupBtn.text()).toBe('前往 YunLeFun ID 注册 / 登录')
    await signupBtn.trigger('click')
    await flushPromises()

    expect(h.state.auth.startLogin).toHaveBeenCalledExactlyOnceWith({
      redirect: '/wallet',
      screenHint: 'signup',
    })
  })
})
