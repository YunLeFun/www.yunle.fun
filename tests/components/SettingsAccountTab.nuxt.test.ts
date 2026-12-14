// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { DOMWrapper, flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import AccountTab from '../../app/components/settings/AccountTab.vue'
import { clearStepUpToken, saveStepUpToken } from '../../app/utils/yunle-oidc'

const h = vi.hoisted(() => ({ s: {} as Record<string, any> }))

mockNuxtImport('useTcbAuth', () => () => ({
  user: h.s.user,
  loading: h.s.loading,
  profileLoadFailed: h.s.profileLoadFailed,
  fetchUser: h.s.fetchUser,
  logout: h.s.logout,
  setUsername: h.s.setUsername,
}))
mockNuxtImport('useMembership', () => () => ({
  isActive: ref(false),
  state: ref(null),
  refresh: h.s.refreshMembership,
}))
mockNuxtImport('useYunleAuthClient', () => () => ({
  getSession: async () => ({
    data: { session: h.s.user?.value ? { access_token: 'user-jwt', user: { id: h.s.user.value.id } } : null },
    error: null,
  }),
  startStepUp: h.s.startStepUp,
}))
mockNuxtImport('useAccountAccess', () => () => ({ refresh: h.s.refreshAccountAccess }))
mockNuxtImport('useAppToast', () => () => ({ add: h.s.toastAdd }))

const stubs = {
  MemberBadge: true,
}

describe('settings account deletion state', () => {
  beforeEach(() => {
    clearStepUpToken()
    h.s.user = ref({ id: 'u1', login: 'tmp_ftddhqtxqnsw', role: 'USER', createdAt: 1_700_000_000_000 })
    h.s.loading = ref(false)
    h.s.profileLoadFailed = ref(false)
    h.s.fetchUser = vi.fn()
    h.s.logout = vi.fn()
    h.s.setUsername = vi.fn()
    h.s.refreshMembership = vi.fn()
    h.s.refreshAccountAccess = vi.fn()
    h.s.toastAdd = vi.fn()
    h.s.startStepUp = vi.fn()
    vi.spyOn($fetch, 'raw').mockImplementation((async (url: string, init: { method?: string, body?: Record<string, unknown> }) => {
      let data: Record<string, unknown> | undefined = init.body
      if (url.endsWith('/v1/account/deletion')) {
        const action = init.method === 'POST'
          ? 'requestAccountDeletion'
          : init.method === 'DELETE'
            ? 'cancelAccountDeletion'
            : 'getAccountDeletionStatus'
        data = { action }
      }
      const res = await h.s.callFunction({ name: 'account-api', data })
      return { ok: true, status: 200, _data: res?.result }
    }) as never)
    h.s.callFunction = vi.fn(async ({ data }: { data: { action: string } }) => {
      if (data.action === 'getAccountDeletionStatus') {
        return {
          result: {
            status: 'pending',
            requestedAt: Date.now() - 1_000,
            scheduledAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
            remainingMs: 30 * 24 * 60 * 60 * 1000,
            canCancel: true,
          },
        }
      }
      if (data.action === 'cancelAccountDeletion') {
        return {
          result: { status: 'none', requestedAt: null, scheduledAt: null, remainingMs: 0, canCancel: false },
        }
      }
      throw new Error(`unexpected action: ${data.action}`)
    })
  })

  it('展示 30 天时间线和冻结说明，并引导到专用恢复页', async () => {
    const wrapper = await mountSuspended(AccountTab, { global: { stubs } })
    await flushPromises()
    await nextTick()

    expect(wrapper.text()).toContain('注销冷静期')
    expect(wrapper.text()).toContain('删除账号与认证绑定')
    expect(wrapper.text()).toContain('释放用户名、GitHub、手机和邮箱绑定')
    expect(wrapper.text()).toContain('会员、云币、支付、AI、存储和第三方授权均已冻结')
    expect(wrapper.text()).not.toContain('账号仍可正常使用')

    expect(wrapper.text()).toContain('前往账号状态页')
    expect(wrapper.text()).not.toContain('撤回注销')
    expect(h.s.logout).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('注销完成态不得误显示为正常使用', async () => {
    h.s.callFunction = vi.fn(async () => ({
      result: {
        status: 'completed',
        requestedAt: Date.now() - 31 * 24 * 60 * 60 * 1000,
        scheduledAt: null,
        remainingMs: 0,
        canCancel: false,
      },
    }))

    const wrapper = await mountSuspended(AccountTab, { global: { stubs } })
    await flushPromises()

    expect(wrapper.text()).toContain('注销已完成')
    expect(wrapper.text()).not.toContain('正常使用')
    expect(wrapper.text()).not.toContain('申请注销')
    wrapper.unmount()
  })

  it('未完成 Step-Up 身份验证时点击申请注销引导重新验证当前账号', async () => {
    h.s.callFunction = vi.fn(async ({ data }: { data: { action: string } }) => {
      if (data.action === 'getAccountDeletionStatus') {
        return {
          result: { status: 'none', requestedAt: null, scheduledAt: null, remainingMs: 0, canCancel: false },
        }
      }
      throw new Error(`unexpected action: ${data.action}`)
    })
    const wrapper = await mountSuspended(AccountTab, {
      attachTo: document.body,
      global: { stubs },
    })
    await flushPromises()

    const openDialog = wrapper.findAll('button').find(button => button.text().includes('申请注销'))
    expect(openDialog).toBeTruthy()
    await openDialog!.trigger('click')
    await flushPromises()

    expect(document.body.textContent).toContain('整个云乐坊统一账号')
    const reauthBtn = [...document.querySelectorAll('button')]
      .find(button => button.textContent?.includes('重新验证身份'))
    expect(reauthBtn).toBeTruthy()
    await new DOMWrapper(reauthBtn!).trigger('click')
    await flushPromises()

    expect(h.s.startStepUp).toHaveBeenCalledWith(expect.objectContaining({
      action: 'request_deletion',
      expectedUid: 'u1',
    }))
    wrapper.unmount()
  })

  it('完成 Step-Up 且勾选已知晓整个云乐坊账号影响后提交注销并强制刷新状态', async () => {
    saveStepUpToken({
      action: 'request_deletion',
      uid: 'u1',
      accessToken: 'step-up-jwt',
      expiresAt: Date.now() + 180_000,
    })
    h.s.callFunction = vi.fn(async ({ data }: { data: { action: string } }) => {
      if (data.action === 'getAccountDeletionStatus') {
        return {
          result: { status: 'none', requestedAt: null, scheduledAt: null, remainingMs: 0, canCancel: false },
        }
      }
      if (data.action === 'requestAccountDeletion') {
        return {
          result: {
            status: 'pending',
            requestedAt: Date.now(),
            scheduledAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
            remainingMs: 30 * 24 * 60 * 60 * 1000,
            canCancel: true,
          },
        }
      }
      throw new Error(`unexpected action: ${data.action}`)
    })
    const wrapper = await mountSuspended(AccountTab, {
      attachTo: document.body,
      global: { stubs },
    })
    await flushPromises()

    const openDialog = wrapper.findAll('button').find(button => button.text().includes('申请注销'))
    expect(openDialog).toBeTruthy()
    await openDialog!.trigger('click')
    await flushPromises()

    const ackCheckbox = document.querySelector<HTMLInputElement>('#account-delete-ack')
    expect(ackCheckbox).toBeTruthy()
    await new DOMWrapper(ackCheckbox!).setValue(true)

    const input = document.querySelector<HTMLInputElement>('#account-delete-confirm')
    expect(input).toBeTruthy()
    await new DOMWrapper(input!).setValue('注销')

    const submit = [...document.querySelectorAll('button')]
      .find(button => button.textContent?.includes('进入 30 天冷静期'))
    expect(submit).toBeTruthy()
    await new DOMWrapper(submit!).trigger('click')
    await flushPromises()

    expect($fetch.raw).toHaveBeenCalledWith(
      expect.stringContaining('/v1/account/deletion'),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ authorization: 'Bearer step-up-jwt' }),
      }),
    )
    expect(h.s.refreshAccountAccess).toHaveBeenCalledWith('u1', true)
    wrapper.unmount()
  })

  it('renders the username row above user ID and opens the customization dialog', async () => {
    const wrapper = await mountSuspended(AccountTab, {
      attachTo: document.body,
      global: { stubs },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('用户名')
    expect(wrapper.text()).toContain('tmp_ftddhqtxqnsw')
    expect(wrapper.text()).toContain('用户 ID')

    const editHandleBtn = wrapper.findAll('button').find(button => button.text().includes('修改用户名'))
    expect(editHandleBtn).toBeTruthy()
    await editHandleBtn!.trigger('click')
    await flushPromises()

    expect(document.body.textContent).toContain('公开主页地址')
    wrapper.unmount()
  })

  it('shows unavailable state with retry and hides username setup when profileLoadFailed is true', async () => {
    h.s.user = ref({ id: 'u1', login: null, role: 'USER', createdAt: 1_700_000_000_000 })
    h.s.profileLoadFailed.value = true

    const wrapper = await mountSuspended(AccountTab, {
      attachTo: document.body,
      global: { stubs },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('暂时无法获取')
    expect(wrapper.text()).toContain('暂不可用')
    expect(wrapper.text()).not.toContain('尚未设置')
    expect(wrapper.text()).not.toContain('临时')
    expect(wrapper.text()).not.toContain('设置用户名')
    expect(wrapper.text()).not.toContain('修改用户名')

    const retryBtn = wrapper.findAll('button').find(button => button.text().includes('重新获取'))
    expect(retryBtn).toBeTruthy()
    await retryBtn!.trigger('click')
    expect(h.s.fetchUser).toHaveBeenCalledOnce()
    wrapper.unmount()
  })
})
