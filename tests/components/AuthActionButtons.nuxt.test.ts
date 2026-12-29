// @vitest-environment nuxt
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import AuthActionButtons from '../../app/components/AuthActionButtons.vue'

describe('auth action buttons', () => {
  it('gives mobile login and registration links accessible names', async () => {
    const wrapper = await mountSuspended(AuthActionButtons)

    const mobileLogin = wrapper.find('a[href="/login"][aria-label="登录"]')
    const mobileSignup = wrapper.find('a[href="/signup"][aria-label="注册"]')

    expect(mobileLogin.exists()).toBe(true)
    expect(mobileLogin.classes()).toContain('lg:hidden')
    expect(mobileLogin.attributes('title')).toBe('登录')
    expect(mobileSignup.exists()).toBe(true)
    expect(mobileSignup.classes()).toContain('lg:hidden')
    expect(mobileSignup.attributes('title')).toBe('注册')
  })

  it('shows explicit action labels without rendering hidden icon buttons alongside them', async () => {
    const wrapper = await mountSuspended(AuthActionButtons, {
      props: { presentation: 'labeled' },
    })

    const labeledLogin = wrapper.find('a[href="/login"]:not([aria-label])')
    const labeledSignup = wrapper.find('a[href="/signup"]:not([aria-label])')
    const iconLogin = wrapper.find('a[href="/login"][aria-label="登录"]')
    const iconSignup = wrapper.find('a[href="/signup"][aria-label="注册"]')

    expect(labeledLogin.text()).toBe('登录')
    expect(labeledSignup.text()).toContain('注册')
    expect(iconLogin.classes()).toContain('hidden')
    expect(iconLogin.classes()).not.toContain('inline-flex')
    expect(iconSignup.classes()).toContain('hidden')
    expect(iconSignup.classes()).not.toContain('inline-flex')
  })

  it('keeps the flight and ticket decorations out of the link names', async () => {
    const wrapper = await mountSuspended(AuthActionButtons)
    const login = wrapper.get('.auth-action--login')
    const signup = wrapper.get('.auth-action--signup')

    expect(login.attributes('href')).toBe('/login')
    expect(login.text()).toBe('登录')
    expect(login.get('.auth-action__flight').attributes('aria-hidden')).toBe('true')
    expect(signup.attributes('href')).toBe('/signup')
    expect(signup.text()).toBe('注册')
    expect(signup.get('.auth-action__stub').attributes('aria-hidden')).toBe('true')
    expect(wrapper.find('button, [tabindex]').exists()).toBe(false)
  })

  it('supports a 2-column full-width grid layout in labeled mode', async () => {
    const wrapper = await mountSuspended(AuthActionButtons, {
      props: { presentation: 'labeled', layout: 'grid' },
    })

    const login = wrapper.find('a[href="/login"]:not([aria-label])')
    const signup = wrapper.find('a[href="/signup"]:not([aria-label])')

    expect(wrapper.classes()).toContain('grid-cols-2')
    expect(login.classes()).toContain('w-full')
    expect(login.classes()).toContain('h-11')
    expect(login.classes()).toContain('rounded-[12px]')
    expect(signup.classes()).toContain('w-full')
    expect(signup.classes()).toContain('h-11')
    expect(signup.classes()).toContain('rounded-[12px]')
  })
})
