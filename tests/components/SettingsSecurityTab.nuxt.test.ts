// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { DOMWrapper, flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import SecurityTab from '../../app/components/settings/SecurityTab.vue'

const h = vi.hoisted(() => ({ s: {} as Record<string, any> }))

mockNuxtImport('useTcbAuth', () => () => ({
  user: h.s.user,
  bindGitHub: h.s.bindGitHub,
  bindWeChat: h.s.bindWeChat,
  unbindIdentity: h.s.unbindIdentity,
  getUserIdentities: h.s.getUserIdentities,
  loading: ref(false),
}))

mockNuxtImport('useYunleAuthClient', () => () => ({
  getSession: h.s.getSession,
}))

const stubs = {
  SettingsSecurityDevices: true,
}

describe('settings security credentials', () => {
  beforeEach(() => {
    h.s.user = ref({
      id: 'email-user',
      email: 'tester@example.com',
      phone: null,
      providers: ['email'],
    })
    h.s.bindGitHub = vi.fn()
    h.s.bindWeChat = vi.fn()
    h.s.unbindIdentity = vi.fn()
    h.s.getUserIdentities = vi.fn(async () => [])
    h.s.getSession = vi.fn(async () => ({ data: { session: null }, error: null }))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('links to YunLeFun ID contact management for email and phone credentials', async () => {
    const wrapper = await mountSuspended(SecurityTab, { global: { stubs } })
    await flushPromises()

    const links = wrapper.findAll('a')
    expect(links.some(a => a.text() === '管理邮箱' && a.attributes('href')?.includes('https://auth.yunle.fun/account/contacts'))).toBe(true)
    expect(links.some(a => a.text() === '管理手机号' && a.attributes('href')?.includes('https://auth.yunle.fun/account/contacts'))).toBe(true)
    expect(links.some(a => a.text() === '通行密钥与密码' && a.attributes('href') === 'https://auth.yunle.fun/account/security')).toBe(true)

    wrapper.unmount()
  })

  it('shows actual credential states and reacts to binding changes without a security score', async () => {
    const wrapper = await mountSuspended(SecurityTab, { global: { stubs } })
    await flushPromises()

    const overview = wrapper.get('[aria-label="登录凭证状态"]')
    expect(overview.text()).toContain('邮箱已绑定')
    expect(overview.text()).toContain('手机未绑定')
    expect(wrapper.find('.security-meter').exists()).toBe(false)

    h.s.user.value = { ...h.s.user.value, phone: '13800138000' }
    await nextTick()
    expect(overview.text()).toContain('手机已绑定')
    expect(overview.text()).not.toContain('未绑定')
    wrapper.unmount()
  })

  it('requires confirmation to unbind an identity and prevents duplicate submission', async () => {
    h.s.user.value.providers = ['email', 'github']
    let finish: () => void = () => {}
    h.s.unbindIdentity.mockImplementation(() => new Promise<void>((resolve) => {
      finish = resolve
    }))
    const wrapper = await mountSuspended(SecurityTab, { attachTo: document.body, global: { stubs } })
    await flushPromises()
    const unbind = wrapper.findAll('button').find(button => button.text() === '解绑')!
    await unbind.trigger('click')
    await flushPromises()
    expect(h.s.unbindIdentity).not.toHaveBeenCalled()
    const dialog = new DOMWrapper(document.querySelector('[role="dialog"]')!)
    const confirm = dialog.findAll('button').find(button => button.text() === '确认解绑')!
    await confirm.trigger('click')
    await flushPromises()
    expect(h.s.unbindIdentity).toHaveBeenCalledExactlyOnceWith('github')
    expect(confirm.attributes('disabled')).toBeDefined()
    finish()
    await flushPromises()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    wrapper.unmount()
  })

  it('shows the GitHub login returned by the bound identity', async () => {
    h.s.getUserIdentities.mockResolvedValue([
      {
        id: 'github',
        name: 'RainCither',
        picture: 'https://avatars.githubusercontent.com/u/1',
      },
    ])

    const wrapper = await mountSuspended(SecurityTab, { global: { stubs } })
    await flushPromises()

    expect(wrapper.text()).toContain('已绑定 @RainCither，可使用 GitHub 登录')

    wrapper.unmount()
  })

  it('displays read-only passkey count and password status when auth summary is available and degrades gracefully otherwise', async () => {
    h.s.getSession = vi.fn(async () => ({
      data: { session: { access_token: 'tok-www-123' } },
      error: null,
    }))
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({
      hasPassword: true,
      passkeyCount: 2,
      passkeyEnabled: true,
      passwordEnabled: true,
    }))

    const wrapper = await mountSuspended(SecurityTab, { global: { stubs } })
    await flushPromises()

    expect(fetchSpy).toHaveBeenCalledWith(
      'https://auth.yunle.fun/account/security/summary',
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer tok-www-123' },
      }),
    )
    const overview = wrapper.get('[aria-label="登录凭证状态"]')
    expect(overview.text()).toContain('通行密钥已绑定（2）')
    expect(overview.text()).toContain('登录密码已设置')
    wrapper.unmount()

    fetchSpy.mockResolvedValueOnce(new Response(null, { status: 503 }))
    const fallbackWrapper = await mountSuspended(SecurityTab, { global: { stubs } })
    await flushPromises()
    const fallbackOverview = fallbackWrapper.get('[aria-label="登录凭证状态"]')
    expect(fallbackOverview.text()).toContain('邮箱已绑定')
    expect(fallbackOverview.text()).not.toContain('通行密钥')
    fallbackWrapper.unmount()
  })
})
