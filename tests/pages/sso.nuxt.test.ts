// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import SsoPage from '../../app/pages/auth/sso.vue'
import { clearAcquisitionAttempt } from '../../app/utils/acquisition-storage'

const h = vi.hoisted(() => ({
  state: {} as Record<string, any>,
}))

mockNuxtImport('useYunleAuthClient', () => () => h.state.cloudbase.auth)
mockNuxtImport('navigateTo', () => (...args: unknown[]) => h.state.navigateTo(...args))
mockNuxtImport('useAccountAccess', () => () => h.state.accountAccess)

vi.mock('~/composables/auth/useAuthSession', () => ({
  useTcbAuthSession: () => h.state.authSession ?? {
    authReady: { value: true },
    authStatus: { value: 'guest' },
    isAuthenticated: { value: false },
    user: { value: null },
    checkAuthStatus: async () => undefined,
  },
}))

function requestRoute(overrides: Record<string, string> = {}) {
  const query = new URLSearchParams({
    client_id: 'cms-web',
    redirect_uri: 'https://cms.yunle.fun/',
    scope: 'identity:bootstrap',
    nonce: 'n'.repeat(43),
    code_challenge: 'a'.repeat(43),
    code_challenge_method: 'S256',
    ...overrides,
  })
  return `/auth/sso?${query.toString()}`
}

async function mount(route = requestRoute()) {
  const wrapper = await mountSuspended(SsoPage, {
    route,
    global: {
      stubs: {
        UIcon: { template: '<span />' },
      },
    },
  })
  await flushPromises()
  return wrapper
}

describe('sSO v3 Provider page', () => {
  beforeEach(() => {
    clearAcquisitionAttempt()
    const callOrder: string[] = []
    const authReady = ref(false)
    const authStatus = ref<'pending' | 'authenticated' | 'guest'>('pending')

    h.state.callOrder = callOrder
    h.state.navigateTo = vi.fn()
    h.state.accountAccess = {
      access: ref({ state: 'active', restricted: false }),
      refresh: vi.fn(async () => undefined),
    }
    h.state.cloudbase = {
      auth: {
        getSession: vi.fn(async () => {
          callOrder.push('get-session')
          return {
            data: { session: { access_token: 'sso-test-token', user: { id: 'user-1', is_anonymous: false } } },
            error: null,
          }
        }),
      },
      app: {
        callFunction: vi.fn(async () => {
          throw new Error('Unexpected CloudBase callFunction')
        }),
      },
    }
    h.state.functionResponse = { ok: true, code: 'b'.repeat(43) }
    h.state.httpFetch = vi.spyOn($fetch, 'raw').mockImplementation(async () => {
      callOrder.push('issue-code')
      return Object.assign(
        Response.json(h.state.functionResponse, { status: h.state.functionResponse?.ok === false ? 403 : 200 }),
        { _data: h.state.functionResponse },
      ) as any
    })
    h.state.authSession = {
      authReady,
      authStatus,
      isAuthenticated: computed(() => authStatus.value === 'authenticated'),
      user: ref({
        id: 'user-1',
        login: 'yunyou',
        nickname: '云游君',
        avatar: '/avatar.png',
      }),
      logout: vi.fn(async () => undefined),
      checkAuthStatus: vi.fn(async () => {
        callOrder.push('restore-session')
        authReady.value = true
        authStatus.value = 'authenticated'
      }),
    }
  })

  it('restores the session, then issues a redirect-only code with every binding', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await mount()

    expect(h.state.callOrder).toEqual(['restore-session', 'get-session', 'get-session', 'issue-code'])
    expect(h.state.cloudbase.app.callFunction).not.toHaveBeenCalled()
    expect(h.state.httpFetch).toHaveBeenCalledWith('https://api.yunle.fun/v1/auth/sso/tickets', expect.objectContaining({
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'authorization': 'Bearer sso-test-token',
      },
      body: {
        action: 'issueSsoCode',
        clientId: 'cms-web',
        mode: 'redirect',
        targetOrigin: 'https://cms.yunle.fun',
        returnUrl: 'https://cms.yunle.fun/',
        scope: 'identity:bootstrap',
        nonce: 'n'.repeat(43),
        codeChallenge: 'a'.repeat(43),
        codeChallengeMethod: 'S256',
        acquisition: null,
        acquisitionAuthMethod: 'unknown',
      },
    }))
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('carries only the captured marketing context alongside the existing SSO bindings', async () => {
    const now = Date.now()
    const source = {
      version: 1,
      firstTouch: {
        capturedAt: now,
        landingHost: 'cook.yunyoujun.cn',
        landingPath: '/',
        referrerHost: 'www.baidu.com',
        utmSource: 'baidu',
        utmMedium: 'organic',
        utmCampaign: '',
      },
      registerTouch: null,
    }
    await mount(requestRoute({ acquisition: JSON.stringify(source) }))
    expect(h.state.httpFetch.mock.calls[0]?.[1].body.acquisition).toEqual(source)
    expect(h.state.httpFetch.mock.calls[0]?.[1].body.clientId).toBe('cms-web')
  })

  it('shows the current account and waits for confirmation when account selection is requested', async () => {
    const wrapper = await mount(requestRoute({ prompt: 'select_account' }))

    expect(wrapper.text()).toContain('云游君')
    expect(wrapper.text()).toContain('@yunyou')
    expect(h.state.httpFetch).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="sso-continue-current-account"]').trigger('click')
    await flushPromises()

    expect(h.state.httpFetch).toHaveBeenCalledTimes(1)
  })

  it('announces pending authorization without keeping confirmation actions or issuing duplicate codes', async () => {
    let resolveAuthorization: ((result: any) => void) | undefined
    h.state.httpFetch.mockReturnValueOnce(new Promise((resolve) => {
      resolveAuthorization = resolve
    }))
    const wrapper = await mount(requestRoute({ prompt: 'select_account' }))
    const continueButton = wrapper.get('[data-testid="sso-continue-current-account"]')

    await Promise.all([continueButton.trigger('click'), continueButton.trigger('click')])
    await flushPromises()

    const progress = wrapper.get('[role="progressbar"]')
    expect(progress.attributes('aria-label')).toBe(wrapper.get('h1').text())
    expect(progress.attributes('aria-label')).toContain('正在登录')
    expect(progress.attributes('data-state')).toBe('indeterminate')
    expect(progress.attributes('aria-valuenow')).toBeUndefined()
    expect(wrapper.get('[role="status"]').text()).toBe('正在获取一次性授权…')
    expect(wrapper.find('[role="status"]').element.closest('[aria-busy="true"]')).toBeNull()
    expect(wrapper.find('[data-testid="sso-continue-current-account"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="sso-use-other-account"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="sso-deny-authorization"]').exists()).toBe(false)
    expect(h.state.httpFetch).toHaveBeenCalledTimes(1)

    resolveAuthorization?.(Object.assign(Response.json({ ok: true, code: 'd'.repeat(43) }), { _data: { ok: true, code: 'd'.repeat(43) } }))
    await flushPromises()

    expect(wrapper.get('[role="status"]').text()).toBe('登录成功，即将返回应用。')
    expect(wrapper.get('[role="progressbar"]').attributes('aria-label')).toBe(wrapper.get('h1').text())
    expect(wrapper.get('[role="progressbar"]').attributes('aria-label')).toContain('正在返回')
    expect(h.state.httpFetch).toHaveBeenCalledTimes(1)
  })

  it('honors consent without offering a Provider account switch', async () => {
    const wrapper = await mount(requestRoute({ prompt: 'consent' }))

    expect(h.state.httpFetch).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="sso-continue-current-account"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="sso-use-other-account"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="sso-deny-authorization"]').exists()).toBe(true)
  })

  it('returns an explicit denial without issuing a code', async () => {
    const wrapper = await mount(requestRoute({ prompt: 'consent' }))

    await wrapper.get('[data-testid="sso-deny-authorization"]').trigger('click')
    await flushPromises()

    expect(h.state.httpFetch).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('已取消授权')
  })

  it('clears the current Provider session before logging in with another account', async () => {
    const wrapper = await mount(requestRoute({ prompt: 'select_account' }))

    await wrapper.get('[data-testid="sso-use-other-account"]').trigger('click')
    await flushPromises()

    expect(h.state.authSession.logout).toHaveBeenCalledTimes(1)
    const destination = h.state.navigateTo.mock.calls.at(-1)?.[0]
    expect(destination.path).toBe('/login')
    const preserved = new URL(destination.query.redirect, 'https://www.yunle.fun')
    expect(preserved.pathname).toBe('/auth/sso')
    expect(preserved.searchParams.get('prompt')).toBe('select_account')
    expect(h.state.httpFetch).not.toHaveBeenCalled()
  })

  it('accepts direct JSON response envelope without changing protocol semantics', async () => {
    h.state.functionResponse = { ok: true, code: 'c'.repeat(43) }
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await mount()
    expect(h.state.callOrder).toEqual(['restore-session', 'get-session', 'get-session', 'issue-code'])
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('routes an unauthenticated valid request through login with the exact request preserved', async () => {
    h.state.authSession.checkAuthStatus.mockImplementation(async () => {
      h.state.callOrder.push('restore-session')
      h.state.authSession.authReady.value = true
      h.state.authSession.authStatus.value = 'guest'
    })
    const route = requestRoute()
    await mount(route)

    expect(h.state.navigateTo).toHaveBeenCalledTimes(1)
    const destination = h.state.navigateTo.mock.calls[0][0]
    expect(destination.path).toBe('/login')
    const preserved = new URL(destination.query.redirect, 'https://www.yunle.fun')
    expect(preserved.pathname).toBe('/auth/sso')
    expect(Object.fromEntries(preserved.searchParams)).toEqual({
      client_id: 'cms-web',
      redirect_uri: 'https://cms.yunle.fun/',
      scope: 'identity:bootstrap',
      nonce: 'n'.repeat(43),
      code_challenge: 'a'.repeat(43),
      code_challenge_method: 'S256',
    })
    expect(h.state.cloudbase.auth.getSession).not.toHaveBeenCalled()
  })

  it('rejects every legacy, implicit, or scope-less request before calling the function', async () => {
    for (const route of [
      '/auth/sso?mode=silent&targetOrigin=https%3A%2F%2Fcms.yunle.fun',
      requestRoute({ scope: '' }),
      requestRoute({ client_id: '' }),
      requestRoute({ code_challenge_method: 'plain' }),
      requestRoute({ prompt: 'login' }),
    ]) {
      const wrapper = await mount(route)
      expect(wrapper.text()).toContain('SSO 请求参数无效')
    }
    expect(h.state.httpFetch).not.toHaveBeenCalled()
  })

  it('rejects a forged native result callback before issuing a code', async () => {
    const wrapper = await mount(requestRoute({
      native_callback_uri: `yunlefun://evil/sso?state=${'s'.repeat(43)}`,
    }))

    expect(wrapper.text()).toContain('SSO 请求参数无效')
    expect(h.state.httpFetch).not.toHaveBeenCalled()
  })

  it('accepts a native result callback only for explicit account selection', async () => {
    const wrapper = await mount(requestRoute({
      native_callback_uri: `yunlefun://auth/sso?state=${'s'.repeat(43)}`,
    }))

    expect(wrapper.text()).toContain('SSO 请求参数无效')
    expect(h.state.httpFetch).not.toHaveBeenCalled()
  })

  it('never redirects to a callback rejected by the authoritative registry', async () => {
    h.state.functionResponse = { ok: false, reason: 'origin_not_allowed' }
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const wrapper = await mount(requestRoute({
      redirect_uri: 'https://evil.example/',
    }))

    expect(h.state.httpFetch).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('SSO 请求未获授权')
    expect(wrapper.get('[role="status"]').text()).toContain('SSO 请求未获授权')
    expect(wrapper.find('[role="status"]').element.closest('[aria-busy="true"]')).toBeNull()
    expect(wrapper.find('[role="progressbar"]').exists()).toBe(false)
    expect(wrapper.findAll('button').some(button => button.text() === '重试')).toBe(true)
    expect(h.state.navigateTo).not.toHaveBeenCalled()
    expect(errorSpy).toHaveBeenCalledTimes(1)
  })
})
