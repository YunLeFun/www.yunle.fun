import { Buffer } from 'node:buffer'
import { createApp, createError, createRouter, defineEventHandler, readBody, setResponseStatus, toWebHandler } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { decodeServerJwtExpMs } from '../../server/utils/oidc-jwt'

function makeJwt(expSeconds: number): string {
  const header = Buffer.from(JSON.stringify({ alg: 'EdDSA' })).toString('base64url')
  const body = Buffer.from(JSON.stringify({ sub: 'uid-1', exp: expSeconds })).toString('base64url')
  return `${header}.${body}.sig`
}

const state = {
  session: {} as {
    user?: { uid: string, name?: string }
    loggedInAt?: number
    secure?: { accessToken?: string, refreshToken?: string, expiresAt?: number }
  },
  config: {
    public: {
      authOrigin: 'https://auth.yunle.fun',
      authClientId: 'www-web',
      financeOrigin: 'https://api.yunle.fun',
    },
  },
}

const fetchFn = Object.assign(vi.fn(), {
  raw: vi.fn(),
})
const getUserSessionMock = vi.fn(async () => state.session)

vi.mock('#imports', () => ({ useRuntimeConfig: () => state.config }))
vi.mock('#app/nuxt', () => ({ useRuntimeConfig: () => state.config }))

for (const [name, value] of Object.entries({
  createError,
  defineEventHandler,
  readBody,
  setResponseStatus,
  useRuntimeConfig: () => state.config,
  disableSessionResponseCaching: vi.fn(),
  assertSameOrigin: vi.fn(),
  rateLimit: vi.fn(),
  decodeServerJwtExpMs,
  getUserSession: getUserSessionMock,
  setUserSession: async (_event: unknown, next: typeof state.session) => {
    state.session = next
  },
  clearUserSession: async () => {
    state.session = {}
  },
  $fetch: fetchFn,
})) {
  vi.stubGlobal(name, value)
}

const { default: loginHandler } = await import('../../server/api/session/login.post')
const { default: bootstrapHandler } = await import('../../server/api/session/bootstrap.post')

const app = createApp().use(
  createRouter()
    .post('/api/session/login', loginHandler)
    .post('/api/session/bootstrap', bootstrapHandler),
)
const serve = toWebHandler(app)

describe('oidc server session sealing & refresh endpoints', () => {
  beforeEach(() => {
    state.session = {}
    fetchFn.mockReset()
    fetchFn.raw.mockReset()
    getUserSessionMock.mockClear()
  })

  it('verifies accessToken via OIDC userinfo and seals tokens + expiresAt in login.post.ts', async () => {
    const expSec = Math.floor(Date.now() / 1000) + 3600
    const accessToken = makeJwt(expSec)
    fetchFn.mockResolvedValueOnce({ sub: 'uid-oidc-1', name: '云游者' })

    const res = await serve(new Request('https://www.yunle.fun/api/session/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ accessToken, refreshToken: 'rt-1' }),
    }))

    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ ok: true, user: { uid: 'uid-oidc-1', name: '云游者' } })
    expect(fetchFn).toHaveBeenCalledWith('https://auth.yunle.fun/api/auth/oauth2/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    expect(state.session.secure).toEqual({
      accessToken,
      refreshToken: 'rt-1',
      expiresAt: expSec * 1000,
    })
  })

  it('rejects 400 on missing tokens and 401 when userinfo verification fails', async () => {
    const missing = await serve(new Request('https://www.yunle.fun/api/session/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ accessToken: 'only-one' }),
    }))
    expect(missing.status).toBe(400)

    fetchFn.mockRejectedValueOnce(new Error('invalid token'))
    const invalid = await serve(new Request('https://www.yunle.fun/api/session/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ accessToken: 'bad-at', refreshToken: 'rt-1' }),
    }))
    expect(invalid.status).toBe(401)
  })

  it('returns 204 without touching getUserSession when no session cookie is present', async () => {
    const res = await serve(new Request('https://www.yunle.fun/api/session/bootstrap', { method: 'POST' }))

    expect(res.status).toBe(204)
    expect(getUserSessionMock).not.toHaveBeenCalled()
    expect(fetchFn.raw).not.toHaveBeenCalled()
  })

  it('returns cached tokens without refreshing when accessToken is still fresh', async () => {
    const freshExp = Date.now() + 30 * 60_000
    state.session = {
      user: { uid: 'uid-1', name: 'Tester' },
      loggedInAt: 1_700_000_000_000,
      secure: { accessToken: 'fresh-at', refreshToken: 'fresh-rt', expiresAt: freshExp },
    }

    const res = await serve(new Request('https://www.yunle.fun/api/session/bootstrap', {
      method: 'POST',
      headers: { cookie: 'ylf_session=sealed' },
    }))
    expect(res.status).toBe(200)
    const freshJson = await res.json() as Record<string, unknown>
    expect(freshJson).toEqual({
      accessToken: 'fresh-at',
      expiresAt: freshExp,
      user: { uid: 'uid-1', name: 'Tester' },
      loggedInAt: 1_700_000_000_000,
    })
    expect(freshJson).not.toHaveProperty('refreshToken')
    expect(fetchFn.raw).not.toHaveBeenCalled()
  })

  it('refreshes expiring tokens via OAuth2 refresh_token grant and re-seals the rotated cookie', async () => {
    state.session = {
      user: { uid: 'uid-1', name: 'Tester' },
      loggedInAt: 1_700_000_000_000,
      secure: { accessToken: 'expiring-at', refreshToken: 'old-rt', expiresAt: Date.now() + 10_000 },
    }
    const nextAt = makeJwt(Math.floor(Date.now() / 1000) + 3600)
    fetchFn.raw.mockResolvedValueOnce({
      ok: true,
      status: 200,
      _data: { access_token: nextAt, refresh_token: 'rotated-rt', expires_in: 3600 },
    })

    const res = await serve(new Request('https://www.yunle.fun/api/session/bootstrap', {
      method: 'POST',
      headers: { cookie: 'ylf_session=sealed' },
    }))
    expect(res.status).toBe(200)
    const json = await res.json() as Record<string, unknown>
    expect(json.accessToken).toBe(nextAt)
    expect(json).not.toHaveProperty('refreshToken')
    expect(json.user).toEqual({ uid: 'uid-1', name: 'Tester' })

    const [, init] = fetchFn.raw.mock.calls[0]!
    expect(fetchFn.raw.mock.calls[0]![0]).toBe('https://auth.yunle.fun/api/auth/oauth2/token')
    const params = new URLSearchParams(init.body as string)
    expect(params.get('grant_type')).toBe('refresh_token')
    expect(params.get('client_id')).toBe('www-web')
    expect(params.get('resource')).toBe('https://api.yunle.fun')
    expect(params.get('refresh_token')).toBe('old-rt')
    expect(state.session.secure?.refreshToken).toBe('rotated-rt')
  })

  it('clears cookie and returns 204 when OIDC refresh fails with 400/401/403', async () => {
    state.session = {
      user: { uid: 'uid-1' },
      secure: { accessToken: 'expired-at', refreshToken: 'revoked-rt', expiresAt: Date.now() - 10_000 },
    }
    fetchFn.raw.mockResolvedValueOnce({ ok: false, status: 401, _data: { error: 'invalid_grant' } })

    const res = await serve(new Request('https://www.yunle.fun/api/session/bootstrap', {
      method: 'POST',
      headers: { cookie: 'ylf_session=sealed' },
    }))
    expect(res.status).toBe(204)
    expect(state.session).toEqual({})
  })
})
