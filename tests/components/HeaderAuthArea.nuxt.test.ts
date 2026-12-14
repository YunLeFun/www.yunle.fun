// @vitest-environment nuxt
import { mockComponent, mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import HeaderAuthArea from '../../app/components/HeaderAuthArea.vue'

const h = vi.hoisted(() => ({
  s: {} as Record<string, any>,
  navigateTo: vi.fn(),
}))

mockNuxtImport('navigateTo', () => h.navigateTo)
mockNuxtImport('preloadComponents', () => (...args: unknown[]) => h.s.preloadComponents(...args))
mockNuxtImport('useUserSession', () => () => ({
  ready: h.s.serverReady,
  loggedIn: h.s.serverLoggedIn,
  user: ref(null),
  session: ref(null),
  fetch: vi.fn(async () => {}),
  clear: vi.fn(async () => {}),
  openInPopup: vi.fn(),
}))

// LazyUserMenu is a Nuxt-generated async component. Mock its source module so
// no real dynamic import can outlive the mounted test environment on slower CI.
mockComponent('UserMenu', {
  template: '<div data-testid="user-menu">user menu</div>',
})
mockComponent('NotificationBell', {
  template: '<button data-testid="notification-bell" />',
})

vi.mock('~/composables/auth/useAuthSession', () => ({
  useTcbAuthSession: () => h.s.auth,
}))
vi.mock('~/composables/useAccountAccess', () => ({
  useAccountAccess: () => ({
    access: h.s.accountAccess,
    refresh: h.s.refreshAccountAccess,
  }),
}))

const globalStubs = {
  AppButton: {
    props: ['label'],
    template: '<button type="button"><slot>{{ label }}</slot></button>',
  },
  HeaderAuthSkeleton: {
    template: '<div data-testid="header-auth-skeleton" />',
  },
  LazyNotificationBell: {
    template: '<button data-testid="notification-bell" />',
  },
  NotificationBell: {
    template: '<button data-testid="notification-bell" />',
  },
  LazyUserMenu: {
    template: '<div data-testid="user-menu">user menu</div>',
  },
  UserMenu: {
    template: '<div data-testid="user-menu">user menu</div>',
  },
  UserMenuSkeleton: {
    template: '<div data-testid="user-menu-skeleton" />',
  },
}

describe('headerAuthArea', () => {
  beforeEach(() => {
    localStorage.clear()
    h.navigateTo.mockReset()
    h.s.authReady = ref(false)
    h.s.isAuthenticated = ref(false)
    h.s.serverReady = ref(true)
    h.s.serverLoggedIn = ref(false)
    h.s.checkAuthStatus = vi.fn(async () => {
      h.s.authReady.value = true
    })
    h.s.preloadComponents = vi.fn().mockResolvedValue(undefined)
    h.s.accountAccess = ref({ restricted: false })
    h.s.refreshAccountAccess = vi.fn(async () => h.s.accountAccess.value)
    h.s.auth = {
      authReady: h.s.authReady,
      checkAuthStatus: h.s.checkAuthStatus,
      isAuthenticated: h.s.isAuthenticated,
    }

    useState<boolean>('header_auth_area_ready', () => false).value = false
    useState<boolean>('header_auth_area_preparing', () => false).value = false
    useState<{ id?: string } | null>('auth_user', () => null).value = null
  })

  it('shows guest actions without loading CloudBase when no restorable session exists', async () => {
    const wrapper = await mountSuspended(HeaderAuthArea, {
      global: { stubs: globalStubs },
    })
    await flushPromises()
    await nextTick()

    expect(h.s.checkAuthStatus).not.toHaveBeenCalled()
    expect(useState<boolean>('auth_ready').value).toBe(true)
    expect(wrapper.text()).toContain('登录')
    expect(wrapper.find('[data-testid="header-auth-skeleton"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('keeps the complete auth skeleton visible while restoring a persisted session', async () => {
    let resolveAuthCheck!: () => void
    h.s.serverLoggedIn.value = true
    h.s.checkAuthStatus.mockImplementationOnce(() => new Promise<void>((resolve) => {
      resolveAuthCheck = () => {
        h.s.authReady.value = true
        resolve()
      }
    }))

    const wrapper = await mountSuspended(HeaderAuthArea, {
      global: { stubs: globalStubs },
    })
    await nextTick()

    expect(wrapper.text()).not.toContain('登录')
    expect(wrapper.find('[data-testid="header-auth-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="notification-bell"]').exists()).toBe(false)

    await flushPromises()
    expect(h.s.checkAuthStatus).toHaveBeenCalledTimes(1)

    resolveAuthCheck()
    await flushPromises()
    await nextTick()

    expect(h.s.preloadComponents).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('登录')
    expect(wrapper.find('[data-testid="header-auth-skeleton"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('switches atomically to the fixed authenticated slot after authentication', async () => {
    h.s.serverLoggedIn.value = true
    h.s.checkAuthStatus.mockImplementationOnce(async () => {
      h.s.authReady.value = true
      h.s.isAuthenticated.value = true
      useState<{ id: string } | null>('auth_user').value = { id: 'user-1' }
    })

    const wrapper = await mountSuspended(HeaderAuthArea, {
      global: { stubs: globalStubs },
    })

    await flushPromises()
    await nextTick()
    await flushPromises()
    await nextTick()
    await flushPromises()
    await nextTick()

    expect(h.s.checkAuthStatus).toHaveBeenCalledTimes(1)
    expect(h.s.preloadComponents).toHaveBeenCalledWith(['UserMenu', 'NotificationBell'])
    expect(wrapper.find('[data-testid="notification-bell"]').exists()).toBe(true)
    expect(
      wrapper.find('[data-testid="user-menu"]').exists()
      || wrapper.find('[data-testid="user-menu-skeleton"]').exists(),
    ).toBe(true)
    expect(useState<boolean>('header_auth_area_ready').value).toBe(true)
    wrapper.unmount()
  })

  it('retains the raw home fragment when a restored session is restricted', async () => {
    const raw = '/#section%2Btwo%2Fmore%3a%41'
    const wrapper = await mountSuspended(HeaderAuthArea, { route: raw, global: { stubs: globalStubs } })
    const original = window.location.href
    window.history.replaceState(window.history.state, '', raw)
    h.s.isAuthenticated.value = true
    h.s.authReady.value = true
    h.s.accountAccess.value = { restricted: true }
    useState('auth_user').value = { id: 'u1' }
    await vi.waitFor(() => expect(h.s.refreshAccountAccess).toHaveBeenCalled())
    await flushPromises()
    window.history.replaceState(window.history.state, '', original)
    expect(h.navigateTo).toHaveBeenCalledWith({
      path: '/account-status',
      hash: '#section+two/more:A',
      state: { ylfRedirectHash: '#section%2Btwo%2Fmore%3a%41' },
    }, { replace: true })
    expect(h.s.preloadComponents).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('does not mount the menu after logout during preload', async () => {
    const wrapper = await mountSuspended(HeaderAuthArea, { global: { stubs: globalStubs } })
    h.s.authReady.value = true
    h.s.isAuthenticated.value = true
    useState('auth_user').value = { id: 'u1' }
    h.s.preloadComponents.mockImplementationOnce(async () => {
      useState('auth_user').value = null
      h.s.isAuthenticated.value = false
    })
    await vi.waitFor(() => expect(h.s.preloadComponents).toHaveBeenCalledOnce())
    await flushPromises()
    expect(useState('header_auth_area_ready').value).toBe(false)
    expect(wrapper.find('[data-testid="notification-bell"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('switches to authenticated controls when a guest logs in after mount', async () => {
    const wrapper = await mountSuspended(HeaderAuthArea, {
      global: { stubs: globalStubs },
    })
    await flushPromises()
    await nextTick()

    expect(wrapper.text()).toContain('登录')

    h.s.isAuthenticated.value = true
    useState<{ id: string } | null>('auth_user').value = { id: 'user-1' }
    await flushPromises()
    await nextTick()
    await flushPromises()
    await nextTick()
    await flushPromises()
    await nextTick()

    expect(h.s.preloadComponents).toHaveBeenCalledWith(['UserMenu', 'NotificationBell'])
    expect(wrapper.find('[data-testid="notification-bell"]').exists()).toBe(true)
    expect(
      wrapper.find('[data-testid="user-menu"]').exists()
      || wrapper.find('[data-testid="user-menu-skeleton"]').exists(),
    ).toBe(true)
  })
})
