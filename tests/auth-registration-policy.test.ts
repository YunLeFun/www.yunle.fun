import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import { useTcbOtp } from '../app/composables/auth/useOtp'

type OtpCore = Parameters<typeof useTcbOtp>[0]

function createCore(smsRegistrationEnabled = false) {
  const signInWithOtp = vi.fn().mockResolvedValue({ data: {}, error: null })
  const signUp = vi.fn()
  const core = {
    smsRegistrationEnabled,
    auth: { signInWithOtp, signUp },
    router: { currentRoute: ref({ query: {} }), push: vi.fn() },
    toast: { add: vi.fn() },
    loading: ref(false),
    error: ref<string | null>(null),
    fetchUser: vi.fn(),
  } as unknown as OtpCore

  return { core, signInWithOtp, signUp }
}

describe('passwordless registration policy', () => {
  it.each([false, true])('applies phone registration policy (%s) and allows existing email users only', async (enabled) => {
    const { core, signInWithOtp } = createCore(enabled)
    const { sendEmailOtp, sendPhoneOtp } = useTcbOtp(core)

    await sendPhoneOtp('13800138000')
    await sendEmailOtp('bound@example.com')

    expect(signInWithOtp.mock.calls).toEqual([
      [{ phone: '13800138000', options: { shouldCreateUser: enabled } }],
      [{ email: 'bound@example.com', options: { shouldCreateUser: false } }],
    ])
  })

  it('blocks registration and redemption of an earlier code before contacting the provider', async () => {
    const { core, signUp } = createCore()
    const { signUpWithPhone, verifySignUpOtp } = useTcbOtp(core)
    const verifyOtp = vi.fn()
    await expect(signUpWithPhone('13800138000')).rejects.toThrow('注册已暂停')
    await expect(verifySignUpOtp({ verifyOtp }, '123456')).rejects.toThrow('注册已暂停')
    expect(signUp).not.toHaveBeenCalled()
    expect(verifyOtp).not.toHaveBeenCalled()
  })
})
