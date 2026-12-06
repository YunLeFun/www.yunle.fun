import { getSafeLoginRedirect } from '~/utils/authRoutes'
import {
  buildOidcAuthorizeUrl,
  buildOidcLogoutUrl,
  consumeOidcFlowState,
  decodeJwtExpMs,
  derivePkceChallenge,
  exchangeOidcCode,
  generateOidcState,
  generatePkceVerifier,
  saveOidcFlowState,
} from '~/utils/yunle-oidc'

export interface YunleMemorySession {
  accessToken: string
  refreshToken: string
  expiresAt: number
  userId?: string
}

export interface YunleSessionEnvelope {
  data: {
    session: {
      access_token: string
      refresh_token: string
      expires_at: number
      user: { id: string }
    } | null
  }
  error: { code: string, message: string } | null
}

const REFRESH_LEEWAY_MS = 60_000
const UNAUTHENTICATED_RESULT: YunleSessionEnvelope = {
  data: { session: null },
  error: { code: 'unauthenticated', message: 'credentials not found' },
}

export function useYunleAuthClient() {
  const nuxtApp = useNuxtApp()
  const config = useRuntimeConfig()
  const authOrigin = String(config.public.authOrigin || 'https://auth.yunle.fun').replace(/\/+$/, '')
  const clientId = String(config.public.authClientId || 'www-web')
  const financeOrigin = String(config.public.financeOrigin || 'https://api.yunle.fun').replace(/\/+$/, '')

  function getStored(): YunleMemorySession | null {
    return (nuxtApp._yunleOidcSession as YunleMemorySession | undefined) ?? null
  }

  function setSession(next: {
    accessToken: string
    refreshToken?: string
    expiresAt?: number | null
    userId?: string
  }): void {
    const existing = getStored()
    const resolvedExpiresAt = next.expiresAt
      ?? decodeJwtExpMs(next.accessToken)
      ?? (Date.now() + 3600_000)
    nuxtApp._yunleOidcSession = {
      accessToken: next.accessToken,
      refreshToken: next.refreshToken !== undefined ? next.refreshToken : (existing?.refreshToken || ''),
      expiresAt: resolvedExpiresAt,
      userId: next.userId ?? existing?.userId,
    }
  }

  function clearSession(): void {
    nuxtApp._yunleOidcSession = null
    nuxtApp._yunleOidcRefreshInflight = null
  }

  async function refreshFromServer(): Promise<YunleMemorySession | null> {
    if (import.meta.server)
      return null
    const existingInflight = nuxtApp._yunleOidcRefreshInflight as Promise<YunleMemorySession | null> | undefined
    if (existingInflight)
      return existingInflight

    const startEpoch = (nuxtApp._serverSessionEpoch as number | undefined) ?? 0
    const run = (async () => {
      try {
        const res = await $fetch<{ accessToken?: string, expiresAt?: number }>('/api/session/bootstrap', {
          method: 'POST',
          timeout: 8_000,
          retry: 0,
        })
        if (((nuxtApp._serverSessionEpoch as number | undefined) ?? 0) !== startEpoch)
          return null
        if (!res?.accessToken) {
          clearSession()
          return null
        }
        // refreshToken 仅保存在服务端 httpOnly cookie 中，刷新后显式清空内存残留并标记已封签。
        setSession({
          accessToken: res.accessToken,
          refreshToken: '',
          expiresAt: res.expiresAt,
        })
        nuxtApp._serverSessionLastSealedAccessToken = res.accessToken
        return getStored()
      }
      catch {
        return null
      }
    })().finally(() => {
      if (nuxtApp._yunleOidcRefreshInflight === run)
        nuxtApp._yunleOidcRefreshInflight = null
    })
    nuxtApp._yunleOidcRefreshInflight = run
    return await run
  }

  async function getSession(): Promise<YunleSessionEnvelope> {
    if (import.meta.server)
      return UNAUTHENTICATED_RESULT

    let current = getStored()
    if (!current?.accessToken)
      return UNAUTHENTICATED_RESULT

    if (Date.now() >= current.expiresAt - REFRESH_LEEWAY_MS) {
      const refreshed = await refreshFromServer()
      if (refreshed?.accessToken)
        current = refreshed
      else if (!getStored() || Date.now() >= current.expiresAt)
        return UNAUTHENTICATED_RESULT
    }

    return {
      data: {
        session: {
          access_token: current.accessToken,
          refresh_token: current.refreshToken,
          expires_at: current.expiresAt,
          user: { id: current.userId || '' },
        },
      },
      error: null,
    }
  }

  async function startLogin(options: { redirect?: string, prompt?: string, screenHint?: 'login' | 'signup' } = {}): Promise<void> {
    if (import.meta.server)
      return
    const safeRedirect = getSafeLoginRedirect(options.redirect)
    const verifier = generatePkceVerifier()
    const codeChallenge = await derivePkceChallenge(verifier)
    const state = generateOidcState()
    const redirectUri = `${window.location.origin}/auth/callback`

    saveOidcFlowState({
      state,
      verifier,
      redirect: safeRedirect,
      createdAt: Date.now(),
    })

    const url = buildOidcAuthorizeUrl({
      authOrigin,
      clientId,
      redirectUri,
      resource: financeOrigin,
      scope: 'openid profile email offline_access',
      state,
      codeChallenge,
      prompt: options.prompt,
      screenHint: options.screenHint,
    })
    window.location.assign(url)
  }

  async function completeCallback(params: { code: string, state: string }): Promise<{ redirect: string }> {
    const flow = consumeOidcFlowState(params.state)
    if (!flow)
      throw new Error('授权状态已过期或无效，请重新发起登录')

    const redirectUri = `${window.location.origin}/auth/callback`
    const tokens = await exchangeOidcCode({
      authOrigin,
      clientId,
      redirectUri,
      resource: financeOrigin,
      code: params.code,
      codeVerifier: flow.verifier,
    })
    const expiresAt = typeof tokens.expires_in === 'number'
      ? Date.now() + tokens.expires_in * 1000
      : (decodeJwtExpMs(tokens.access_token) ?? Date.now() + 3600_000)

    setSession({
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token || '',
      expiresAt,
    })
    return { redirect: getSafeLoginRedirect(flow.redirect) }
  }

  function redirectToLogout(postLogoutPath = '/login'): void {
    if (import.meta.server || typeof window === 'undefined')
      return
    const url = buildOidcLogoutUrl({
      authOrigin,
      clientId,
      postLogoutRedirectUri: `${window.location.origin}${postLogoutPath}`,
    })
    window.location.assign(url)
  }

  return {
    getSession,
    setSession,
    clearSession,
    startLogin,
    completeCallback,
    redirectToLogout,
  }
}
