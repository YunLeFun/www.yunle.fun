import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import AccountStatusPage from '../../app/pages/account-status.vue'

const h = vi.hoisted(() => ({ s: {} as Record<string, any>, navigateTo: vi.fn() }))

mockNuxtImport('useAccountAccess', () => () => ({
  access: h.s.access,
  loading: h.s.loading,
  refresh: h.s.refresh,
  recoverAccount: h.s.recoverAccount,
}))
mockNuxtImport('useTcbAuth', () => () => ({
  user: h.s.user,
  logout: h.s.logout,
  startLogin: h.s.startLogin,
}))
mockNuxtImport('navigateTo', () => h.navigateTo)

const stubs = {
  Alert: { template: '<aside><slot /></aside>' },
  AlertDescription: { template: '<p><slot /></p>' },
  AlertTitle: { template: '<strong><slot /></strong>' },
  Button: {
    props: ['disabled', 'variant'],
    emits: ['click'],
    template: '<button type="button" :disabled="disabled" :data-variant="variant" @click="$emit(\'click\')"><slot /></button>',
  },
  Card: { template: '<section><slot /></section>' },
  CardContent: { template: '<div><slot /></div>' },
  CardDescription: { template: '<p><slot /></p>' },
  CardFooter: { template: '<footer><slot /></footer>' },
  CardHeader: { template: '<header><slot /></header>' },
  CardTitle: { template: '<div><slot /></div>' },
  Dialog: {
    props: ['open'],
    template: '<div v-if="open"><slot /></div>',
  },
  DialogClose: { template: '<div><slot /></div>' },
  DialogContent: { template: '<section><slot /></section>' },
  DialogDescription: { template: '<p><slot /></p>' },
  DialogFooter: { template: '<footer><slot /></footer>' },
  DialogHeader: { template: '<header><slot /></header>' },
  DialogTitle: { template: '<h2><slot /></h2>' },
  NuxtLink: { template: '<a><slot /></a>' },
  Spinner: true,
}

describe('account status page', () => {
  beforeEach(() => {
    registerEndpoint('/api/session', () => ({}))
    h.s.loading = ref(false)
    h.s.user = ref({ id: 'u1' })
    h.s.refresh = vi.fn(async () => h.s.access.value)
    h.s.recoverAccount = vi.fn(async () => ({ state: 'active', restricted: false }))
    h.s.logout = vi.fn()
    h.s.startLogin = vi.fn()
    h.navigateTo.mockReset()
  })

  it('待注销用户看到精确截止时间、冻结说明，并可明确恢复', async () => {
    h.s.access = ref({
      state: 'deletion_pending',
      restricted: true,
      recoverable: true,
      requestedAt: Date.UTC(2026, 6, 1, 1),
      scheduledAt: Date.UTC(2026, 6, 31, 1, 30),
    })

    const wrapper = await mountSuspended(AccountStatusPage, { global: { stubs } })
    await flushPromises()

    const page = wrapper.get('[data-slot="account-status-page"]')
    expect(page.classes()).not.toContain('overflow-x-hidden')
    expect(wrapper.get('[data-slot="account-status-background"]').classes()).toContain('overflow-hidden')
    expect(wrapper.text()).toContain('账号注销冷静期')
    expect(wrapper.text()).toContain('2026年7月31日 09:30')
    expect(wrapper.text()).toContain('中国标准时间（UTC+8）')
    expect(wrapper.text()).toContain('会员、云币、支付、AI、存储和第三方授权均已冻结')

    const recover = wrapper.findAll('button').find(button => button.text().includes('恢复账号'))
    expect(recover).toBeTruthy()
    expect(recover!.attributes('data-variant')).toBe('brand')
    await recover!.trigger('click')
    await flushPromises()
    expect(h.s.recoverAccount).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('确认恢复账号')

    const confirm = wrapper.findAll('button').find(button => button.text().includes('确认恢复'))
    expect(confirm).toBeTruthy()
    await confirm!.trigger('click')
    await flushPromises()
    expect(h.s.recoverAccount).toHaveBeenCalledOnce()
    expect(h.navigateTo).toHaveBeenCalledWith('/', { replace: true })
  })

  it('管理员封禁展示公开原因、期限、案件编号和申诉入口', async () => {
    h.s.access = ref({
      state: 'admin_banned',
      restricted: true,
      recoverable: false,
      publicReason: '违反社区行为规范',
      caseId: 'BAN-20260723-ABC123',
      appealUrl: '/docs/contact?topic=appeal',
      startedAt: Date.UTC(2026, 6, 23, 1),
      expiresAt: Date.UTC(2026, 7, 22, 1),
      permanent: false,
    })

    const wrapper = await mountSuspended(AccountStatusPage, { global: { stubs } })
    await flushPromises()

    expect(wrapper.text()).toContain('账号已被封禁')
    expect(wrapper.text()).toContain('违反社区行为规范')
    expect(wrapper.text()).toContain('BAN-20260723-ABC123')
    expect(wrapper.text()).toContain('2026年8月22日 09:00')
    expect(wrapper.text()).toContain('提交申诉')
    expect(wrapper.text()).not.toContain('恢复账号')
  })

  it('到期清理阶段明确不可恢复', async () => {
    h.s.access = ref({
      state: 'deletion_finalizing',
      restricted: true,
      recoverable: false,
      scheduledAt: Date.UTC(2026, 6, 23, 1),
    })

    const wrapper = await mountSuspended(AccountStatusPage, { global: { stubs } })
    await flushPromises()

    expect(wrapper.text()).toContain('账号正在完成注销')
    expect(wrapper.text()).toContain('已超过可恢复截止时间')
    expect(wrapper.text()).not.toContain('恢复账号')
  })

  it('网络或代理异常时提示排查梯子/VPN 与 *.yunle.fun 直连', async () => {
    h.s.access = ref({
      state: 'unavailable',
      restricted: true,
      unavailableReason: 'network',
    })

    const wrapper = await mountSuspended(AccountStatusPage, { global: { stubs } })
    await flushPromises()

    expect(wrapper.text()).toContain('暂时无法核验账号状态')
    expect(wrapper.text()).toContain('当前网络暂时无法连接云乐坊状态服务')
    expect(wrapper.text()).toContain('检查代理或 VPN（梯子）')
    expect(wrapper.text()).toContain('*.yunle.fun')
    expect(wrapper.text()).toContain('api.yunle.fun')
    expect(wrapper.text()).toContain('异常类型：无法连接状态服务')
    expect(wrapper.text()).toContain('重新检查')
  })

  it('超时异常明确提示网络请求超时', async () => {
    h.s.access = ref({
      state: 'unavailable',
      restricted: true,
      unavailableReason: 'timeout',
    })

    const wrapper = await mountSuspended(AccountStatusPage, { global: { stubs } })
    await flushPromises()

    expect(wrapper.text()).toContain('网络请求超时')
    expect(wrapper.text()).toContain('异常类型：网络请求超时')
  })

  it('会话过期展示重新登录按钮并调用 startLogin', async () => {
    h.s.access = ref({
      state: 'unavailable',
      restricted: true,
      unavailableReason: 'session_expired',
    })

    const wrapper = await mountSuspended(AccountStatusPage, { global: { stubs } })
    await flushPromises()

    expect(wrapper.text()).toContain('登录状态已过期')
    expect(wrapper.text()).toContain('当前登录凭证已失效')
    const relogin = wrapper.findAll('button').find(button => button.text().includes('重新登录'))
    expect(relogin).toBeTruthy()
    await relogin!.trigger('click')
    await flushPromises()
    expect(h.s.startLogin).toHaveBeenCalledWith({ redirect: '/' })
  })

  it('点击重新检查恢复正常后自动跳转回目标页', async () => {
    h.s.access = ref({
      state: 'unavailable',
      restricted: true,
      unavailableReason: 'network',
    })
    h.s.refresh = vi.fn(async (_uid?: string, force?: boolean) => {
      if (force)
        h.s.access.value = { state: 'active', restricted: false }
      return h.s.access.value
    })

    const wrapper = await mountSuspended(AccountStatusPage, { global: { stubs } })
    await flushPromises()
    expect(h.navigateTo).not.toHaveBeenCalled()

    const recheck = wrapper.findAll('button').find(button => button.text().includes('重新检查'))
    expect(recheck).toBeTruthy()
    await recheck!.trigger('click')
    await flushPromises()

    expect(h.navigateTo).toHaveBeenCalledWith('/', { replace: true })
  })

  it('ignores a manual recheck after logout resets shared access to active', async () => {
    h.s.access = ref({ state: 'unavailable', restricted: true, unavailableReason: 'network' })
    const wrapper = await mountSuspended(AccountStatusPage, { global: { stubs } })
    await flushPromises()
    h.s.refresh.mockImplementationOnce(async () => {
      h.s.user.value = null
      h.s.access.value = { state: 'active', restricted: false }
      return h.s.access.value
    })
    await wrapper.findAll('button').find(button => button.text().includes('重新检查'))!.trigger('click')
    await flushPromises()
    expect(h.s.refresh).toHaveBeenLastCalledWith('u1', true)
    expect(h.navigateTo).not.toHaveBeenCalled()
    expect(wrapper.text()).not.toContain('返回云乐坊')
    wrapper.unmount()
  })

  it('账号状态为 active 时仍提供返回云乐坊兜底按钮', async () => {
    h.s.access = ref({
      state: 'active',
      restricted: false,
    })

    const wrapper = await mountSuspended(AccountStatusPage, { global: { stubs } })
    await flushPromises()

    expect(wrapper.text()).toContain('账号状态正常')
    expect(wrapper.text()).toContain('返回云乐坊')
  })
})
