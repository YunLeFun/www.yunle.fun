import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ACQUISITION_WRITE_TIMEOUT_MS, useAuthAcquisition } from '../app/composables/auth/useAcquisition'
import { clearPendingAcquisition, readPendingAcquisition } from '../app/utils/acquisition-pending'
import { bindAcquisitionOAuthState, captureAcquisitionEntry, clearAcquisitionAttempt, currentAcquisitionAttempt, setAcquisitionAuthMethod } from '../app/utils/acquisition-storage'

const userId = 'authenticated-user'
let output: ReturnType<typeof vi.fn>
function authenticated(uid = userId) {
  return { getSession: vi.fn().mockResolvedValue({ data: { session: { access_token: 'acq-jwt', user: { id: uid } } }, error: null }) } as never
}

beforeEach(() => {
  output = vi.fn()
  vi.spyOn(console, 'info').mockImplementation(output)
  vi.spyOn(Math, 'random').mockReturnValue(0.99)
})

afterEach(() => {
  clearAcquisitionAttempt()
  clearPendingAcquisition()
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('authentication acquisition recording', () => {
  it('sends only the frozen account equality guard and context; application and write subject still come from the server', async () => {
    captureAcquisitionEntry(new URL('https://www.yunle.fun/?utm_source=zhihu'), '', {})
    const httpFetch = vi.fn().mockResolvedValue({ ok: true, status: 200, _data: { ok: true, status: 'recorded' } })
    await useAuthAcquisition(authenticated(), { financeOrigin: 'https://api.yunle.fun', httpFetch }).recordAfterAuthentication('phone_otp', userId)
    expect(httpFetch).toHaveBeenCalledWith('https://api.yunle.fun/account-api', expect.objectContaining({
      body: {
        action: 'recordUserAcquisition',
        expectedUserId: userId,
        authMethod: 'phone_otp',
        context: expect.objectContaining({ version: 1, registerTouch: expect.objectContaining({ utmSource: 'zhihu' }) }),
      },
    }))
    expect(currentAcquisitionAttempt()).toBeNull()
  })

  it('leaves Registry-validated SSO application attribution to the SSO service', async () => {
    const nonce = 'a'.repeat(43)
    captureAcquisitionEntry(new URL(`/auth/sso?${new URLSearchParams({ client_id: 'cook-web', redirect_uri: 'https://cook.yunyoujun.cn/', nonce, scope: 'identity:bootstrap', code_challenge: 'c'.repeat(43), code_challenge_method: 'S256' })}`, 'https://www.yunle.fun'), '', {})
    const httpFetch = vi.fn()
    const recorder = useAuthAcquisition(authenticated(), { financeOrigin: 'https://api.yunle.fun', httpFetch })
    await recorder.recordAfterAuthentication('github', userId)
    expect(httpFetch).not.toHaveBeenCalled()
    expect(recorder.ssoAcquisition('cook-web', 'https://cook.yunyoujun.cn/', nonce)).toEqual({ acquisition: null, acquisitionAuthMethod: 'github' })
    expect(recorder.ssoAcquisition('cook-web', 'https://cook.yunyoujun.cn/', 'b'.repeat(43))).toBeUndefined()
  })

  it('keeps authentication successful and logs only a safe terminal outcome for an unknown HTTP failure', async () => {
    captureAcquisitionEntry(new URL('https://www.yunle.fun/?utm_source=newsletter'), '', {})
    const httpFetch = vi.fn().mockRejectedValue(new Error('private provider detail'))
    await expect(useAuthAcquisition(authenticated(), { financeOrigin: 'https://api.yunle.fun', httpFetch }).recordAfterAuthentication('github', userId)).resolves.toBeUndefined()
    expect(currentAcquisitionAttempt()).toBeNull()
    expect(output).toHaveBeenCalledWith('[acquisition]', { surface: 'website', trigger: 'authentication', outcome: 'terminal_failure', attempts: 1 })
    expect(JSON.stringify(output.mock.calls)).not.toMatch(/newsletter|private|authenticated-user/)
  })

  it('clears completed attempts for idempotent or ineligible-account responses', async () => {
    captureAcquisitionEntry(new URL('https://www.yunle.fun/'), '', {})
    const httpFetch = vi.fn().mockResolvedValue({ ok: true, status: 200, _data: { ok: true, status: 'skipped', reason: 'existing_account' } })
    await useAuthAcquisition(authenticated(), { financeOrigin: 'https://api.yunle.fun', httpFetch }).recordAfterAuthentication('email_otp', userId)
    expect(currentAcquisitionAttempt()).toBeNull()
  })

  it('bounds a hanging write so successful authentication can continue', async () => {
    vi.useFakeTimers()
    captureAcquisitionEntry(new URL('https://www.yunle.fun/?utm_source=zhihu'), '', {})
    const httpFetch = vi.fn(() => new Promise(() => {}))
    const completed = useAuthAcquisition(authenticated(), { financeOrigin: 'https://api.yunle.fun', httpFetch: httpFetch as never }).recordAfterAuthentication('phone_otp', userId)
    await vi.advanceTimersByTimeAsync(ACQUISITION_WRITE_TIMEOUT_MS)
    await expect(completed).resolves.toBeUndefined()
    expect(currentAcquisitionAttempt()?.context?.registerTouch?.utmSource).toBe('zhihu')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('uses the backend equality guard when the token account changes between getSession and HTTP send', async () => {
    vi.useFakeTimers()
    captureAcquisitionEntry(new URL('https://www.yunle.fun/?utm_source=original'), '', {})
    let actualTokenUser = userId
    const auth = {
      getSession: vi.fn(async () => {
        const session = { access_token: 'acq-jwt', user: { id: actualTokenUser } }
        actualTokenUser = 'new-account'
        return { data: { session }, error: null }
      }),
    }
    const httpFetch = vi.fn(async (_url: string, init: { body: Record<string, unknown> }) => ({
      ok: true,
      status: 200,
      _data: init.body.expectedUserId === actualTokenUser
        ? { ok: true, status: 'recorded' }
        : { ok: false, statusCode: 409, retryable: false, code: 'acquisition_account_changed' },
    }))
    await useAuthAcquisition(auth as never, { financeOrigin: 'https://api.yunle.fun', httpFetch: httpFetch as never }).recordAfterAuthentication('phone_otp', userId)
    await vi.advanceTimersByTimeAsync(12000)
    expect(httpFetch).toHaveBeenCalledTimes(1)
    expect(httpFetch.mock.calls[0]?.[1].body.expectedUserId).toBe(userId)
    expect(readPendingAcquisition()).toBeNull()
    expect(output).toHaveBeenCalledWith('[acquisition]', expect.objectContaining({ outcome: 'identity_changed', statusCode: 409 }))
  })

  it('recovers a transient write using the original OAuth method/context after a document refresh', async () => {
    vi.useFakeTimers()
    const values = new Map<string, string>()
    const store = {
      getItem: (key: string) => values.get(key) || null,
      setItem: (key: string, value: string) => { values.set(key, value) },
      removeItem: (key: string) => { values.delete(key) },
    }
    vi.stubGlobal('window', { sessionStorage: store })
    captureAcquisitionEntry(new URL('https://www.yunle.fun/?utm_source=original'), '', { session: store })
    const firstFetch = vi.fn().mockResolvedValue({ ok: false, status: 503, _data: { ok: false, statusCode: 503, retryable: true } })
    await useAuthAcquisition(authenticated(), { financeOrigin: 'https://api.yunle.fun', httpFetch: firstFetch }).recordAfterAuthentication('github', userId)
    const originalPending = readPendingAcquisition()
    captureAcquisitionEntry(new URL('https://www.yunle.fun/profile'), '', { session: store })
    const secondFetch = vi.fn().mockResolvedValue({ ok: true, status: 200, _data: { ok: true, status: 'recorded' } })
    const recovered = useAuthAcquisition(authenticated(), { financeOrigin: 'https://api.yunle.fun', httpFetch: secondFetch })
    await recovered.resumeAfterSessionRecovery(userId)
    expect(secondFetch).not.toHaveBeenCalled()
    vi.clearAllTimers()
    await vi.advanceTimersByTimeAsync(2000)
    await recovered.resumeAfterSessionRecovery(userId, 'online')
    expect(secondFetch).toHaveBeenCalledWith('https://api.yunle.fun/account-api', expect.objectContaining({
      body: { action: 'recordUserAcquisition', expectedUserId: userId, authMethod: 'github', context: originalPending?.context },
    }))
    expect(readPendingAcquisition()).toBeNull()
  })

  it('records an OAuth callback only for its original state and never recaptures a replacement attempt', async () => {
    captureAcquisitionEntry(new URL('https://www.yunle.fun/?utm_source=original'), '', {})
    const original = setAcquisitionAuthMethod('github')!
    expect(bindAcquisitionOAuthState(original, 'prd-github-original123')).toBe(true)
    const httpFetch = vi.fn().mockResolvedValue({ ok: true, status: 200, _data: { ok: true, status: 'recorded' } })
    const recorder = useAuthAcquisition(authenticated(), { financeOrigin: 'https://api.yunle.fun', httpFetch })
    await recorder.recordAfterOAuthAuthentication('github', userId, 'prd-github-other123')
    await recorder.recordAfterOAuthAuthentication('github', userId, null)
    expect(httpFetch).not.toHaveBeenCalled()
    captureAcquisitionEntry(new URL('https://www.yunle.fun/login?utm_source=replacement'), '', {})
    await recorder.recordAfterOAuthAuthentication('github', userId, 'prd-github-original123')
    expect(httpFetch).not.toHaveBeenCalled()
    expect(currentAcquisitionAttempt()?.context?.registerTouch?.utmSource).toBe('replacement')
  })

  it('preserves a matching OAuth state through the provider callback and records its frozen source', async () => {
    captureAcquisitionEntry(new URL('https://www.yunle.fun/?utm_source=original'), '', {})
    bindAcquisitionOAuthState(setAcquisitionAuthMethod('github')!, 'prd-github-original123')
    const expected = currentAcquisitionAttempt()
    const callback = captureAcquisitionEntry(new URL('https://www.yunle.fun/auth/callback?code=private&state=prd-github-original123&utm_source=github'), 'https://github.com/', {})
    expect(callback).toEqual(expected)
    const httpFetch = vi.fn().mockResolvedValue({ ok: true, status: 200, _data: { ok: true, status: 'recorded' } })
    await useAuthAcquisition(authenticated(), { financeOrigin: 'https://api.yunle.fun', httpFetch }).recordAfterOAuthAuthentication('github', userId, 'prd-github-original123')
    expect(httpFetch).toHaveBeenCalledWith('https://api.yunle.fun/account-api', expect.objectContaining({
      body: expect.objectContaining({ authMethod: 'github', context: expected?.context }),
    }))
  })

  it('sends recordUserAcquisition over direct HTTPS and preserves 409 / 503 retry contracts', async () => {
    vi.useFakeTimers()
    captureAcquisitionEntry(new URL('https://www.yunle.fun/?utm_source=direct-http'), '', {})
    const httpFetch = vi.fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        _data: { ok: false, code: 'acquisition_unavailable', error: 'busy', statusCode: 503, retryable: true },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        _data: { ok: true, status: 'recorded' },
      })
    const recorder = useAuthAcquisition(authenticated(), {
      financeOrigin: 'https://api.yunle.fun',
      httpFetch,
    })
    await recorder.recordAfterAuthentication('github', userId)
    expect(output).toHaveBeenCalledWith('[acquisition]', expect.objectContaining({ outcome: 'retryable_failure', statusCode: 503 }))
    await vi.advanceTimersByTimeAsync(11_000)
    expect(output).toHaveBeenCalledWith('[acquisition]', expect.objectContaining({ outcome: 'recorded' }))
    expect(httpFetch).toHaveBeenCalledWith('https://api.yunle.fun/account-api', expect.objectContaining({
      headers: { 'content-type': 'application/json', 'authorization': 'Bearer acq-jwt' },
      body: expect.objectContaining({ action: 'recordUserAcquisition', expectedUserId: userId, authMethod: 'github' }),
    }))

    captureAcquisitionEntry(new URL('https://www.yunle.fun/?utm_source=mismatch'), '', {})
    const mismatchFetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 409,
      _data: { ok: false, code: 'acquisition_account_changed', error: 'changed', statusCode: 409, retryable: false },
    })
    await useAuthAcquisition(authenticated(), {
      financeOrigin: 'https://api.yunle.fun',
      httpFetch: mismatchFetch,
    }).recordAfterAuthentication('phone_otp', userId)
    expect(output).toHaveBeenCalledWith('[acquisition]', expect.objectContaining({ outcome: 'identity_changed', statusCode: 409 }))
    expect(readPendingAcquisition()).toBeNull()
  })
})
