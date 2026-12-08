import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import {
  buildOidcAuthorizeUrl,
  buildOidcLogoutUrl,
  clearStepUpToken,
  consumeOidcFlowState,
  consumeStepUpToken,
  decodeJwtExpMs,
  decodeJwtSub,
  derivePkceChallenge,
  generatePkceVerifier,
  hasAuthHintCookie,
  isPlaceholderAuthEmail,
  isSilentAuthError,
  readStepUpToken,
  saveOidcFlowState,
  saveStepUpToken,
} from '~/utils/yunle-oidc'

function createMemoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
    removeItem: (key: string) => {
      map.delete(key)
    },
  }
}

function makeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'EdDSA', typ: 'at+jwt' })).toString('base64url')
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${header}.${body}.signature`
}

describe('yunle-oidc client utilities', () => {
  it('derives an RFC 7636 S256 PKCE code challenge without padding', async () => {
    const verifier = generatePkceVerifier()
    const challenge = await derivePkceChallenge(verifier)
    const expected = createHash('sha256').update(verifier).digest('base64url')

    expect(verifier).toMatch(/^[\w-]{43}$/)
    expect(challenge).toBe(expected)
    expect(challenge).not.toContain('=')
  })

  it('stores OIDC flow state, enforces single-use consumption, and drops expired entries', () => {
    const storage = createMemoryStorage()
    const now = 1_700_000_000_000
    vi.spyOn(Date, 'now').mockReturnValue(now)

    saveOidcFlowState({
      state: 'state-fresh',
      verifier: 'verifier-fresh',
      redirect: '/wallet',
      createdAt: now,
    }, storage)
    saveOidcFlowState({
      state: 'state-stale',
      verifier: 'verifier-stale',
      redirect: '/profile',
      createdAt: now - 11 * 60_000,
    }, storage)

    expect(consumeOidcFlowState('state-stale', storage)).toBeNull()
    expect(consumeOidcFlowState('state-unknown', storage)).toBeNull()
    expect(consumeOidcFlowState('state-fresh', storage)).toEqual({
      state: 'state-fresh',
      verifier: 'verifier-fresh',
      redirect: '/wallet',
      createdAt: now,
    })
    // Single-use: second consume returns null
    expect(consumeOidcFlowState('state-fresh', storage)).toBeNull()
    vi.restoreAllMocks()
  })

  it('builds valid OIDC authorize and logout URLs targeting auth.yunle.fun', () => {
    const challenge1 = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'
    const authorize = new URL(buildOidcAuthorizeUrl({
      authOrigin: 'https://auth.yunle.fun/',
      clientId: 'www-web',
      redirectUri: 'https://www.yunle.fun/auth/callback',
      resource: 'https://api.yunle.fun',
      state: 'state_1234567890abcdef',
      codeChallenge: challenge1,
    }))

    expect(authorize.origin).toBe('https://auth.yunle.fun')
    expect(authorize.pathname).toBe('/api/auth/oauth2/authorize')
    expect(authorize.searchParams.get('client_id')).toBe('www-web')
    expect(authorize.searchParams.get('redirect_uri')).toBe('https://www.yunle.fun/auth/callback')
    expect(authorize.searchParams.get('response_type')).toBe('code')
    expect(authorize.searchParams.get('resource')).toBe('https://api.yunle.fun')
    expect(authorize.searchParams.get('code_challenge')).toBe(challenge1)
    expect(authorize.searchParams.get('code_challenge_method')).toBe('S256')
    expect(authorize.searchParams.get('scope')).toBe('openid profile email offline_access')
    expect(authorize.searchParams.has('screen_hint')).toBe(false)

    const challenge2 = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
    const signupAuthorize = new URL(buildOidcAuthorizeUrl({
      authOrigin: 'https://auth.yunle.fun/',
      clientId: 'www-web',
      redirectUri: 'https://www.yunle.fun/auth/callback',
      resource: 'https://api.yunle.fun',
      state: 'state_2345678901abcdef',
      codeChallenge: challenge2,
      screenHint: 'signup',
    }))
    expect(signupAuthorize.searchParams.get('screen_hint')).toBe('signup')

    const logout = new URL(buildOidcLogoutUrl({
      authOrigin: 'https://auth.yunle.fun/',
      clientId: 'www-web',
      postLogoutRedirectUri: 'https://www.yunle.fun/login',
    }))
    expect(logout.pathname).toBe('/logout')
    expect(logout.searchParams.get('client_id')).toBe('www-web')
    expect(logout.searchParams.get('post_logout_redirect_uri')).toBe('https://www.yunle.fun/login')
  })

  it('identifies synthetic placeholder emails and decodes JWT exp timestamps in ms', () => {
    expect(isPlaceholderAuthEmail('phone_138@auth.invalid')).toBe(true)
    expect(isPlaceholderAuthEmail('13800138000@PHONE.AUTH.INVALID')).toBe(true)
    expect(isPlaceholderAuthEmail('me@yunyoujun.cn')).toBe(false)
    expect(isPlaceholderAuthEmail(null)).toBe(false)

    const token = makeJwt({ sub: 'u1', exp: 1_800_000_000 })
    expect(decodeJwtExpMs(token)).toBe(1_800_000_000_000)
    expect(decodeJwtExpMs('invalid.jwt')).toBeNull()
  })

  it('supports prompt=none, hint cookie detection, silent errors, and silent flow metadata', () => {
    const challenge = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'
    const silentAuthorize = new URL(buildOidcAuthorizeUrl({
      authOrigin: 'https://auth.yunle.fun',
      clientId: 'www-web',
      redirectUri: 'https://www.yunle.fun/auth/callback',
      resource: 'https://api.yunle.fun',
      state: 'state_silent_12345678',
      codeChallenge: challenge,
      prompt: 'none',
    }))
    expect(silentAuthorize.searchParams.get('prompt')).toBe('none')

    expect(hasAuthHintCookie('a=1; ylf_auth_hint=1')).toBe(true)
    expect(hasAuthHintCookie('ylf_auth_hint=')).toBe(false)
    expect(isSilentAuthError('login_required')).toBe(true)
    expect(isSilentAuthError('access_denied')).toBe(false)

    const storage = createMemoryStorage()
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)
    saveOidcFlowState({
      state: 'state-silent',
      verifier: 'verifier-silent',
      redirect: '/explore',
      createdAt: 1_700_000_000_000,
      silent: true,
    }, storage)
    expect(consumeOidcFlowState('state-silent', storage)?.silent).toBe(true)
    vi.restoreAllMocks()
  })

  it('supports max_age on authorize URLs, decodeJwtSub, and short-lived single-user Step-Up token storage', () => {
    const challenge = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'
    const stepUpUrl = new URL(buildOidcAuthorizeUrl({
      authOrigin: 'https://auth.yunle.fun',
      clientId: 'www-web',
      redirectUri: 'https://www.yunle.fun/auth/callback',
      resource: 'https://api.yunle.fun',
      scope: 'openid account:deletion:read account:deletion:write',
      state: 'state_step_up_123456',
      codeChallenge: challenge,
      prompt: 'login',
      maxAge: 300,
    }))
    expect(stepUpUrl.searchParams.get('prompt')).toBe('login')
    expect(stepUpUrl.searchParams.get('max_age')).toBe('300')
    expect(stepUpUrl.searchParams.get('scope')).toBe('openid account:deletion:read account:deletion:write')

    const jwt = makeJwt({ sub: 'u-stepup-1', exp: 1_800_000_000 })
    expect(decodeJwtSub(jwt)).toBe('u-stepup-1')
    expect(decodeJwtSub('invalid')).toBeNull()

    const storage = createMemoryStorage()
    const now = 1_700_000_000_000
    vi.spyOn(Date, 'now').mockReturnValue(now)

    saveStepUpToken({
      action: 'request_deletion',
      uid: 'u-stepup-1',
      accessToken: jwt,
      expiresAt: now + 600_000,
    }, storage)
    // TTL is capped at 270s
    const stored = readStepUpToken('request_deletion', 'u-stepup-1', storage)
    expect(stored).toMatchObject({ action: 'request_deletion', uid: 'u-stepup-1', accessToken: jwt })
    expect(stored!.expiresAt).toBe(now + 270_000)

    // Mismatched UID is rejected
    expect(readStepUpToken('request_deletion', 'u-other', storage)).toBeNull()

    // Consuming removes it
    expect(consumeStepUpToken('request_deletion', 'u-stepup-1', storage)?.accessToken).toBe(jwt)
    expect(readStepUpToken('request_deletion', 'u-stepup-1', storage)).toBeNull()

    saveStepUpToken({
      action: 'request_deletion',
      uid: 'u-stepup-1',
      accessToken: jwt,
      expiresAt: now + 10_000,
    }, storage)
    clearStepUpToken(storage)
    expect(readStepUpToken('request_deletion', 'u-stepup-1', storage)).toBeNull()
    vi.restoreAllMocks()
  })
})
