// @vitest-environment nuxt
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  token: 'token-1',
  refreshSession: vi.fn(),
  callRest: vi.fn(),
}))

mockNuxtImport('useYunleAuthClient', () => () => ({
  getSession: async () => ({ data: { session: h.token ? { access_token: h.token } : null } }),
  refreshSession: h.refreshSession,
}))

mockNuxtImport('useYunleRest', () => () => h.callRest)

const { normalizeAccountAccessResponse, useAccountAccess } = await import('../../app/composables/useAccountAccess')

function createDeferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

describe('useAccountAccess', () => {
  beforeEach(() => {
    h.token = 'token-1'
    h.refreshSession.mockReset()
    h.callRest.mockReset()
    useAccountAccess().clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('falls back to callRest only when proxy route is absent, not on authoritative proxy 404', async () => {
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ message: 'missing' }), {
      status: 404,
      headers: {
        'content-type': 'application/json',
        'x-account-access-proxy': '1',
      },
    }))
    vi.stubGlobal('fetch', fetchSpy)

    const { refresh } = useAccountAccess()
    const proxyDenied = await refresh('u1', true)
    expect(h.callRest).not.toHaveBeenCalled()
    expect(proxyDenied).toMatchObject({ state: 'unavailable', restricted: true })

    fetchSpy.mockResolvedValue(new Response(null, { status: 404 }))
    h.callRest.mockResolvedValueOnce({ state: 'active', restricted: false })
    const fallbackResult = await refresh('u1', true)
    expect(h.callRest).toHaveBeenCalledWith('/v1/account/access', { method: 'GET', requiresAuth: true, bearerToken: 'token-1' })
    expect(fallbackResult).toEqual({ state: 'active', restricted: false })
  })

  it('refreshes session once on 401 and retries with new token', async () => {
    let calls = 0
    const fetchSpy = vi.fn(async () => {
      calls += 1
      if (calls === 1)
        return new Response(null, { status: 401, headers: { 'x-account-access-proxy': '1' } })
      return new Response(JSON.stringify({ state: 'active', restricted: false }), {
        status: 200,
        headers: { 'content-type': 'application/json', 'x-account-access-proxy': '1' },
      })
    })
    vi.stubGlobal('fetch', fetchSpy)
    h.refreshSession.mockImplementation(async () => {
      h.token = 'token-2'
      return { accessToken: 'token-2', userId: 'u1' }
    })

    const result = await useAccountAccess().refresh('u1', true)
    expect(h.refreshSession).toHaveBeenCalledTimes(1)
    expect(calls).toBe(2)
    expect(result).toEqual({ state: 'active', restricted: false })
  })

  it('discards stale in-flight response after clear()', async () => {
    const deferred = createDeferred<Response>()
    vi.stubGlobal('fetch', vi.fn(() => deferred.promise))

    const { access, refresh, clear } = useAccountAccess()
    const pending = refresh('u1', true)
    await flushPromises()
    clear()

    deferred.resolve(new Response(JSON.stringify({ state: 'admin_banned', restricted: true, caseId: 'BAN-STALE' }), {
      status: 200,
      headers: { 'content-type': 'application/json', 'x-account-access-proxy': '1' },
    }))
    const clearedResult = await pending
    expect(access.value).toEqual({ state: 'active', restricted: false })
    expect(clearedResult).toEqual({ state: 'unavailable', restricted: true })
  })

  it('waits for superseding same-user refresh instead of returning stale active state early', async () => {
    const firstResponse = createDeferred<Response>()
    const secondResponse = createDeferred<Response>()
    const fetchSpy = vi.fn()
      .mockImplementationOnce(() => firstResponse.promise)
      .mockImplementationOnce(() => secondResponse.promise)
    vi.stubGlobal('fetch', fetchSpy)

    const { access, refresh } = useAccountAccess()
    const firstRun = refresh('u1', true)
    await flushPromises()
    const secondRun = refresh('u1', true)

    firstResponse.resolve(new Response(JSON.stringify({ state: 'active', restricted: false }), {
      status: 200,
      headers: { 'content-type': 'application/json', 'x-account-access-proxy': '1' },
    }))
    await Promise.resolve()

    secondResponse.resolve(new Response(JSON.stringify({ state: 'admin_banned', restricted: true, caseId: 'BAN-NEW' }), {
      status: 200,
      headers: { 'content-type': 'application/json', 'x-account-access-proxy': '1' },
    }))

    const [firstResult, secondResult] = await Promise.all([firstRun, secondRun])
    expect(firstResult).toEqual({ state: 'admin_banned', restricted: true, caseId: 'BAN-NEW' })
    expect(secondResult).toEqual({ state: 'admin_banned', restricted: true, caseId: 'BAN-NEW' })
    expect(access.value).toEqual({ state: 'admin_banned', restricted: true, caseId: 'BAN-NEW' })
  })

  it('returns newer settled active status when superseding refresh finishes first', async () => {
    const firstResponse = createDeferred<Response>()
    const secondResponse = createDeferred<Response>()
    const fetchSpy = vi.fn()
      .mockImplementationOnce(() => firstResponse.promise)
      .mockImplementationOnce(() => secondResponse.promise)
    vi.stubGlobal('fetch', fetchSpy)

    const { access, refresh } = useAccountAccess()
    const firstRun = refresh('u1', true)
    await flushPromises()
    const secondRun = refresh('u1', true)

    // Superseding refresh settles first and deletes inflightByApp in finally.
    secondResponse.resolve(new Response(JSON.stringify({ state: 'active', restricted: false }), {
      status: 200,
      headers: { 'content-type': 'application/json', 'x-account-access-proxy': '1' },
    }))
    expect(await secondRun).toEqual({ state: 'active', restricted: false })

    // Stale first refresh settles afterwards and must return the newer settled active result.
    firstResponse.resolve(new Response(JSON.stringify({ state: 'admin_banned', restricted: true }), {
      status: 200,
      headers: { 'content-type': 'application/json', 'x-account-access-proxy': '1' },
    }))
    expect(await firstRun).toEqual({ state: 'active', restricted: false })
    expect(access.value).toEqual({ state: 'active', restricted: false })
  })

  it('classifies stalled same-origin body reads as timeout instead of invalid_response', async () => {
    vi.useFakeTimers()
    try {
      vi.stubGlobal('fetch', vi.fn((_input: unknown, init?: RequestInit) => Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json', 'x-account-access-proxy': '1' }),
        json: () => new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const abortErr = new Error('The operation was aborted')
            abortErr.name = 'AbortError'
            reject(abortErr)
          }, { once: true })
        }),
      } as unknown as Response)))

      const pending = useAccountAccess().refresh('u1', true)
      await vi.advanceTimersByTimeAsync(8_000)
      await vi.advanceTimersByTimeAsync(400)
      await vi.advanceTimersByTimeAsync(8_000)

      const result = await pending
      expect(result).toEqual({
        state: 'unavailable',
        restricted: true,
        unavailableReason: 'timeout',
      })
    }
    finally {
      vi.useRealTimers()
    }
  })

  it('sanitizes out-of-range dates and cross-origin appealUrl on direct fallback responses', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })))
    h.callRest.mockResolvedValueOnce({
      state: 'admin_banned',
      restricted: true,
      startedAt: 1e20,
      expiresAt: 1_765_000_000_000,
      appealUrl: 'https://evil.example/appeal',
    })

    const result = await useAccountAccess().refresh('u1', true)
    expect(result).toEqual({
      state: 'admin_banned',
      restricted: true,
      expiresAt: 1_765_000_000_000,
    })
    expect(normalizeAccountAccessResponse({
      state: 'admin_banned',
      restricted: true,
      appealUrl: '//evil.example',
    })).toEqual({ state: 'admin_banned', restricted: true })
    expect(normalizeAccountAccessResponse({
      state: 'admin_banned',
      restricted: true,
      appealUrl: '/a/..//evil.example',
    })).toEqual({ state: 'admin_banned', restricted: true })

    h.callRest.mockResolvedValueOnce({
      state: 'admin_banned',
      restricted: true,
      appealUrl: '/a/..//evil.example',
    })
    expect(await useAccountAccess().refresh('u1', true)).toEqual({
      state: 'admin_banned',
      restricted: true,
    })
  })

  it('does not follow a new login for the same ID after clear, or retry an abandoned proxy request', async () => {
    const old = createDeferred<Response>()
    const fetchSpy = vi.fn().mockReturnValueOnce(old.promise).mockResolvedValueOnce(Response.json({ state: 'active', restricted: false }))
    vi.stubGlobal('fetch', fetchSpy)
    const { refresh, clear, access } = useAccountAccess()
    const stale = refresh('u1')
    await flushPromises()
    clear()
    await refresh('u1')
    old.resolve(new Response(null, { status: 404 }))
    expect(await stale).toEqual({ state: 'unavailable', restricted: true })
    expect(access.value.state).toBe('active')
    expect(h.callRest).not.toHaveBeenCalled()
  })

  it('blocks a mismatched renewal and clears stale successful cache entries', async () => {
    const fetchSpy = vi.fn()
      .mockResolvedValueOnce(Response.json({ state: 'active', restricted: false }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ state: 'admin_banned', restricted: true }))
    vi.stubGlobal('fetch', fetchSpy)
    h.refreshSession.mockResolvedValue({ userId: 'u2', accessToken: 'other' })
    const { refresh } = useAccountAccess()
    await refresh('u1')
    expect(await refresh('u1', true)).toMatchObject({ restricted: true, unavailableReason: 'session_expired' })
    expect(fetchSpy).toHaveBeenCalledTimes(2)
    expect(await refresh('u1')).toMatchObject({ state: 'admin_banned' })
  })

  it('discards late deletion cancellation and rechecks access before declaring recovery', async () => {
    const pending = { state: 'deletion_pending', restricted: true, recoverable: true, scheduledAt: Date.now() + 60_000 }
    const banned = { state: 'admin_banned', restricted: true }
    const fetchSpy = vi.fn()
      .mockResolvedValueOnce(Response.json(pending))
      .mockResolvedValueOnce(Response.json(banned))
      .mockResolvedValueOnce(Response.json(pending))
      .mockResolvedValueOnce(Response.json(banned))
    vi.stubGlobal('fetch', fetchSpy)
    const { refresh, recoverAccount, access, clear, loading } = useAccountAccess()
    await refresh('u1')
    const old = createDeferred<unknown>()
    h.callRest.mockReturnValueOnce(old.promise).mockResolvedValueOnce({ status: 'none' })
    const request = recoverAccount('u1')
    clear()
    await refresh('u2')
    old.resolve({ status: 'none' })
    expect(await request).toMatchObject({ restricted: true })
    expect(access.value).toEqual(banned)
    expect(loading.value).toBe(false)
    await refresh('u2', true)
    expect(await recoverAccount('u2')).toEqual(banned)
    expect(fetchSpy).toHaveBeenCalledTimes(4)
  })
})
