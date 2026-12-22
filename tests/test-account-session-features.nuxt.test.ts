// @vitest-environment nuxt
import type { User } from '../app/composables/auth/types'
import { mockNuxtImport, mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { getQuery } from 'h3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, shallowRef } from 'vue'
import { clearNuxtState, useState } from '#app'
import PrivacyTab from '../app/components/settings/PrivacyTab.vue'
import SignInCalendar from '../app/components/SignInCalendar.vue'
import { useSignIn } from '../app/composables/useSignIn'
import { useUserProfile } from '../app/composables/useUserProfile'
import { clearPublicProfileClientCache } from '../app/utils/public-profile-client'

const h = vi.hoisted(() => ({ callFunction: vi.fn(), refreshCoin: vi.fn(), toast: vi.fn() }))
const publicRead = vi.fn()
registerEndpoint('/api/profile', { method: 'GET', handler: event => publicRead(getQuery(event)) })
const user = shallowRef<User | null>(null)
mockNuxtImport('useYunleAuthClient', () => () => ({
  getSession: async () => ({
    data: { session: user.value ? { access_token: 'user-jwt', user: { id: user.value.id } } : null },
    error: null,
  }),
}))
mockNuxtImport('useTcbAuth', () => () => ({ user }))
mockNuxtImport('useCoin', () => () => ({ refresh: h.refreshCoin }))
mockNuxtImport('useAppToast', () => () => ({ add: h.toast }))

let signIn: ReturnType<typeof useSignIn>
let profile: ReturnType<typeof useUserProfile>
const Harness = defineComponent({
  setup() {
    const sharedUser = useState<User | null>('auth_user')
    sharedUser.value = user.value
    profile = useUserProfile()
    signIn = useSignIn()
    return () => null
  },
})
const restricted = { result: { ok: false, code: 'synthetic_action_forbidden', retryable: false } }
const signed = { balance: 21, reward: 1, alreadySigned: false, dateKey: '2026-10-16', isMember: false, currentStreak: 1, longestStreak: 1, weekProgress: 1, weekLen: 7, milestoneReward: 3, milestone: null }
const regularUser = (id: string): User => ({ id, role: 'USER', hasPassword: true, providers: [], identities: [], createdAt: '', updatedAt: '' })

describe('test-account session feature restrictions', () => {
  beforeEach(() => {
    clearNuxtState()
    clearPublicProfileClientCache()
    if (typeof localStorage !== 'undefined')
      localStorage.clear()
    user.value = regularUser('user-1')
    h.callFunction.mockReset()
    h.refreshCoin.mockReset()
    h.toast.mockReset()
    publicRead.mockReset()
    vi.spyOn($fetch, 'raw').mockImplementation((async (url: string, init: { method?: string, body?: Record<string, unknown>, query?: Record<string, unknown> }) => {
      if (url.endsWith('/account-api') && init.body?.action === 'getProfile')
        return { ok: true, status: 200, _data: publicRead({ userId: init.body.userId, login: init.body.login }) }
      if (url.endsWith('/v1/account/profiles'))
        return { ok: true, status: 200, _data: publicRead(init.query) }
      if (url.endsWith('/v1/account/profiles/me')) {
        const res = await h.callFunction({
          name: 'account-api',
          data: {
            action: 'upsertMyProfile',
            profile: init.body,
            ...(init.query?.restrictionResponse ? { restrictionResponse: init.query.restrictionResponse } : {}),
          },
        })
        return { ok: true, status: 200, _data: res?.result }
      }
      if (url.endsWith('/v1/account/signin/status')) {
        const res = await h.callFunction({ url, method: init.method, query: init.query })
        return { ok: true, status: 200, _data: res?.result }
      }
      if (url.endsWith('/v1/account/signin/history')) {
        const res = await h.callFunction({ url, method: init.method, query: init.query })
        return { ok: true, status: 200, _data: res?.result }
      }
      if (url.endsWith('/v1/account/signin')) {
        const res = await h.callFunction({ url, method: init.method, query: init.query })
        return { ok: true, status: 200, _data: res?.result }
      }
      if (url.endsWith('/v1/account/me')) {
        const res = await h.callFunction({ url, method: init.method })
        return { ok: true, status: 200, _data: res?.result }
      }
      const res = await h.callFunction({ name: 'account-api', data: init.body })
      return { ok: true, status: 200, _data: res?.result }
    }) as never)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('treats automatic sign-in denial as a shared limitation without retrying, crediting or warning', async () => {
    const wrapper = await mountSuspended(Harness)
    h.callFunction.mockResolvedValue(restricted)
    expect(await signIn.autoClaim()).toBeNull()
    expect(signIn.restricted.value).toBe(true)
    expect(signIn.status.value).toBeNull()
    await signIn.autoClaim()
    await signIn.fetchStatus()
    await signIn.fetchHistory()
    expect(await signIn.signIn()).toBeNull()
    expect(h.callFunction).toHaveBeenCalledOnce()
    expect(h.callFunction).toHaveBeenCalledWith({
      url: 'https://api.yunle.fun/v1/account/signin',
      method: 'POST',
      query: { restrictionResponse: 'v1' },
    })
    expect(h.refreshCoin).not.toHaveBeenCalled()
    expect(console.warn).not.toHaveBeenCalled()
    const calendar = await mountSuspended(SignInCalendar)
    expect(calendar.get('[data-testid="test-account-sign-in"]').attributes('role')).toBe('status')
    expect(calendar.text()).toContain('测试账号暂不支持签到奖励')
    expect(calendar.text()).not.toContain('今日待领取')
    expect(calendar.find('button, [role="img"]').exists()).toBe(false)
    calendar.unmount()
    wrapper.unmount()
  })

  it.each(['fetchStatus', 'fetchHistory'] as const)('recognizes a read restriction from %s', async (method) => {
    const wrapper = await mountSuspended(Harness)
    h.callFunction.mockResolvedValue(restricted)
    await signIn[method]()
    expect(h.callFunction).toHaveBeenCalledWith({
      url: method === 'fetchStatus'
        ? 'https://api.yunle.fun/v1/account/signin/status'
        : 'https://api.yunle.fun/v1/account/signin/history',
      method: 'GET',
      query: { restrictionResponse: 'v1' },
    })
    expect(signIn.restricted.value).toBe(true)
    expect(console.warn).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('also recognizes HTTP 403 synthetic_action_forbidden on sign-in REST routes without warning', async () => {
    const wrapper = await mountSuspended(Harness)
    vi.spyOn($fetch, 'raw').mockResolvedValueOnce({
      ok: false,
      status: 403,
      _data: { error: '测试账号暂不支持此功能', code: 'synthetic_action_forbidden' },
    } as never)
    expect(await signIn.fetchStatus()).toBeNull()
    expect(signIn.restricted.value).toBe(true)
    expect(console.warn).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('keeps a genuine sign-in failure retryable and preserves successful normal-account rewards', async () => {
    const wrapper = await mountSuspended(Harness)
    h.callFunction.mockRejectedValueOnce(new Error('FUNCTIONS_INVOCATION_FAILED'))
    expect(await signIn.autoClaim()).toBeNull()
    expect(signIn.restricted.value).toBe(false)
    expect(console.warn).toHaveBeenCalledOnce()
    h.callFunction.mockResolvedValueOnce({ result: signed })
    expect(await signIn.autoClaim()).toEqual(signed)
    expect(signIn.signedToday.value).toBe(true)
    expect(h.refreshCoin).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('discards a restriction from the previous user and resets shared sign-in state', async () => {
    const wrapper = await mountSuspended(Harness)
    let complete!: (value: unknown) => void
    h.callFunction.mockImplementationOnce(() => new Promise(resolve => complete = resolve))
    const pending = signIn.fetchStatus()
    await vi.waitFor(() => expect(complete).toBeTypeOf('function'))
    user.value = regularUser('user-2')
    complete(restricted)
    await pending
    await flushPromises()
    expect(signIn.restricted.value).toBe(false)
    h.callFunction.mockResolvedValueOnce({ result: signed })
    await signIn.autoClaim()
    expect(signIn.signedToday.value).toBe(true)
    user.value = regularUser('user-3')
    await flushPromises()
    expect(signIn.status.value).toBeNull()
    wrapper.unmount()
  })

  it('reads public profiles directly over anonymous HTTP without calling session auth', async () => {
    const wrapper = await mountSuspended(Harness)
    const result = { userId: 'fixture-reader', hideFollowing: true }
    publicRead.mockReturnValueOnce(result)
    expect(await profile.getProfile({ userId: result.userId })).toEqual(result)
    expect(publicRead).toHaveBeenCalledWith({ userId: result.userId, login: undefined })
    expect(h.callFunction).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('shares explicit public-profile denial, skips repeated sync and keeps it scoped to the current user', async () => {
    const wrapper = await mountSuspended(Harness)
    h.callFunction.mockResolvedValue(restricted)
    expect(await profile.upsertMyProfile({ nickname: 'test' })).toBeNull()
    expect(h.callFunction).toHaveBeenCalledWith({ name: 'account-api', data: { action: 'upsertMyProfile', profile: { nickname: 'test' }, restrictionResponse: 'v1' } })
    expect(profile.syncRestricted.value).toBe(true)
    await profile.upsertMyProfile({ nickname: 'test' })
    expect(h.callFunction).toHaveBeenCalledOnce()
    expect(console.warn).not.toHaveBeenCalled()
    const nextUser = regularUser('user-2')
    user.value = nextUser
    useState<User | null>('auth_user').value = nextUser
    expect(profile.syncRestricted.value).toBe(false)
    h.callFunction.mockResolvedValueOnce({ result: { userId: nextUser.id, nickname: 'normal' } })
    expect(await profile.upsertMyProfile({ nickname: 'normal' })).toMatchObject({ userId: nextUser.id })
    wrapper.unmount()
  })

  it('continues to warn on a genuine public-profile sync failure', async () => {
    const wrapper = await mountSuspended(Harness)
    h.callFunction.mockRejectedValueOnce(new Error('FUNCTIONS_INVOCATION_FAILED'))
    expect(await profile.upsertMyProfile({ nickname: 'test' })).toBeNull()
    expect(profile.syncRestricted.value).toBe(false)
    expect(console.warn).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('discards a public-profile denial after the user changes', async () => {
    const wrapper = await mountSuspended(Harness)
    let complete!: (value: unknown) => void
    h.callFunction.mockImplementationOnce(() => new Promise(resolve => complete = resolve))
    const pending = profile.upsertMyProfile({ nickname: 'test' })
    await vi.waitFor(() => expect(complete).toBeTypeOf('function'))
    useState<User | null>('auth_user').value = regularUser('user-2')
    complete(restricted)
    expect(await pending).toBeNull()
    expect(profile.syncRestricted.value).toBe(false)
    wrapper.unmount()
  })

  it('rolls back a denied privacy update, shows the limitation and disables further edits without a failure toast', async () => {
    const harness = await mountSuspended(Harness)
    publicRead.mockReturnValueOnce(null)
    const wrapper = await mountSuspended(PrivacyTab)
    await flushPromises()
    h.callFunction.mockResolvedValueOnce(restricted)
    await wrapper.get('button[role="switch"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="test-account-profile-sync"]').text()).toContain('登录和账户读取不受影响')
    const switches = wrapper.findAll('button[role="switch"]')
    expect(switches).toHaveLength(3)
    expect(switches.every(item => item.attributes('disabled') !== undefined)).toBe(true)
    expect(switches[0].attributes('aria-checked')).toBe('false')
    expect(h.toast).not.toHaveBeenCalled()
    wrapper.unmount()
    harness.unmount()
  })

  it('shows a retryable save failure for a genuine privacy service outage', async () => {
    const harness = await mountSuspended(Harness)
    publicRead.mockReturnValueOnce(null)
    const wrapper = await mountSuspended(PrivacyTab)
    await flushPromises()
    h.callFunction.mockRejectedValueOnce(new Error('network unavailable'))
    await wrapper.get('button[role="switch"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="test-account-profile-sync"]').exists()).toBe(false)
    expect(wrapper.get('button[role="switch"]').attributes('disabled')).toBeUndefined()
    expect(h.toast).toHaveBeenCalledWith(expect.objectContaining({ title: '保存失败，请重试', color: 'error' }))
    wrapper.unmount()
    harness.unmount()
  })

  it('deduplicates concurrent sign-in status/history fetches and skips extra refreshes when already signed', async () => {
    const wrapper = await mountSuspended(Harness)
    h.callFunction.mockImplementation(async ({ url }: { url?: string }) => {
      if (url?.endsWith('/v1/account/signin/status'))
        return { result: { ...signed, alreadySigned: undefined, signedToday: true } }
      if (url?.endsWith('/v1/account/signin/history'))
        return { result: { days: [{ dateKey: '2026-10-16', coins: 1, isMember: false, milestone: false }] } }
      if (url?.endsWith('/v1/account/signin'))
        return { result: { ...signed, alreadySigned: true } }
      return { result: null }
    })

    const [s1, s2] = await Promise.all([signIn.fetchStatus(), signIn.fetchStatus()])
    const [h1, h2] = await Promise.all([signIn.fetchHistory(), signIn.fetchHistory()])
    expect(s1?.signedToday).toBe(true)
    expect(s2?.signedToday).toBe(true)
    expect(h1).toHaveLength(1)
    expect(h2).toHaveLength(1)

    const statusCalls = h.callFunction.mock.calls.filter(([arg]) => arg.url?.endsWith('/v1/account/signin/status'))
    const historyCalls = h.callFunction.mock.calls.filter(([arg]) => arg.url?.endsWith('/v1/account/signin/history'))
    expect(statusCalls).toHaveLength(1)
    expect(historyCalls).toHaveLength(1)

    await signIn.autoClaim()
    expect(h.refreshCoin).not.toHaveBeenCalled()

    h.callFunction.mockClear()
    const nuxtApp = useNuxtApp() as Record<string, unknown>
    nuxtApp._signInStatusInflight = undefined
    nuxtApp._signInHistoryInflight = undefined
    useState<unknown>('signin_status').value = null
    useState<unknown[]>('signin_history').value = []
    useState<number>('signin_history_version').value = 0
    useState<number>('signin_status_loaded_at').value = 0
    useState<number>('signin_history_loaded_at').value = 0

    const calendar = await mountSuspended(SignInCalendar)
    await flushPromises()

    const calendarStatusCalls = h.callFunction.mock.calls.filter(([arg]) => arg.url?.endsWith('/v1/account/signin/status'))
    const calendarHistoryCalls = h.callFunction.mock.calls.filter(([arg]) => arg.url?.endsWith('/v1/account/signin/history'))
    expect(calendarStatusCalls).toHaveLength(1)
    expect(calendarHistoryCalls).toHaveLength(1)
    calendar.unmount()
    wrapper.unmount()
  })

  it('reuses fresh prefetched sign-in status and history on SignInCalendar mount and refreshes on historyVersion bump', async () => {
    const wrapper = await mountSuspended(Harness)
    const todayKey = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
    h.callFunction.mockImplementation(async ({ url }: { url?: string }) => {
      if (url?.endsWith('/v1/account/signin/status'))
        return { result: { ...signed, dateKey: todayKey, alreadySigned: undefined, signedToday: true } }
      if (url?.endsWith('/v1/account/signin/history'))
        return { result: { days: [{ dateKey: todayKey, coins: 1, isMember: false, milestone: false }] } }
      return { result: null }
    })

    await Promise.all([signIn.fetchStatus(), signIn.fetchHistory()])
    h.callFunction.mockClear()

    const calendar = await mountSuspended(SignInCalendar)
    await flushPromises()
    expect(h.callFunction).not.toHaveBeenCalled()
    expect(calendar.text()).toContain('满 7 天额外奖励 +3 云币')
    expect(calendar.text()).toContain('+2 会员')

    useState<number>('signin_history_version').value += 1
    await flushPromises()
    const forcedHistoryCalls = h.callFunction.mock.calls.filter(([arg]) => arg.url?.endsWith('/v1/account/signin/history'))
    expect(forcedHistoryCalls).toHaveLength(1)
    calendar.unmount()
    wrapper.unmount()
  })

  it('expires cached sign-in status across China midnight even within 30s TTL', async () => {
    const wrapper = await mountSuspended(Harness)
    const todayKey = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
    useState<unknown>('signin_status').value = {
      ...signed,
      dateKey: '1999-12-31',
      signedToday: true,
    }
    useState<number>('signin_status_loaded_at').value = Date.now()
    h.callFunction.mockResolvedValueOnce({
      result: { ...signed, dateKey: todayKey, signedToday: false },
    })

    const next = await signIn.fetchStatus()
    expect(next?.signedToday).toBe(false)
    expect(next?.dateKey).toBe(todayKey)
    expect(h.callFunction).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('skips POST /v1/account/signin in autoClaim when status.signedToday is already true for today', async () => {
    const wrapper = await mountSuspended(Harness)
    const todayKey = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
    h.callFunction.mockResolvedValueOnce({
      result: { ...signed, dateKey: todayKey, signedToday: true },
    })

    await signIn.fetchStatus()
    expect(await signIn.autoClaim()).toBeNull()
    const postCalls = h.callFunction.mock.calls.filter(([arg]) => arg.url?.endsWith('/v1/account/signin'))
    expect(postCalls).toHaveLength(0)
    wrapper.unmount()
  })
})
