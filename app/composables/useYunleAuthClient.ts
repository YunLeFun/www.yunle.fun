import type { StepUpAction } from '~/utils/yunle-oidc'
import { getSafeLoginRedirect } from '~/utils/authRoutes'
import {
  buildOidcAuthorizeUrl,
  buildOidcLogoutUrl,
  clearStepUpToken,
  consumeOidcFlowState,
  decodeJwtExpMs,
  decodeJwtSub,
  derivePkceChallenge,
  exchangeOidcCode,
  fetchOidcUserInfo,
  generateOidcState,
  generatePkceVerifier,
  hasAuthHintCookie,
  saveOidcFlowState,
  saveStepUpToken,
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
const AUTO_LOGIN_ATTEMPT_KEY = 'ylf_www_auto_login_v1'
const SILENT_SKIP_PATHS = new Set(['/auth/callback', '/login', '/signup', '/account-status'])
const UNAUTHENTICATED_RESULT: YunleSessionEnvelope = {
  data: { session: null },
  error: { code: 'unauthenticated', message: 'credentials not found' },
}

function normalizeRoutePath(pathname: string): string {
  if (pathname === '/')
    return '/'
  return pathname.replace(/\/+$/, '') || '/'
}

function readAutoLoginFlag(): string | null {
  if (import.meta.server || typeof sessionStorage === 'undefined')
    return null
  try {
    return sessionStorage.getItem(AUTO_LOGIN_ATTEMPT_KEY)
  }
  catch {
    return null
  }
}

function writeAutoLoginFlag(value: 'attempted' | 'logged_out'): void {
  if (import.meta.server || typeof sessionStorage === 'undefined')
    return
  try {
    sessionStorage.setItem(AUTO_LOGIN_ATTEMPT_KEY, value)
  }
  catch {
    // Ignore restricted sessionStorage errors.
  }
}

function clearAutoLoginFlag(): void {
  if (import.meta.server || typeof sessionStorage === 'undefined')
    return
  try {
    sessionStorage.removeItem(AUTO_LOGIN_ATTEMPT_KEY)
  }
  catch {
    // Ignore restricted sessionStorage errors.
  }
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
    clearStepUpToken()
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
    const isSilent = options.prompt === 'none'
    if (!isSilent)
      clearAutoLoginFlag()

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
      ...(isSilent ? { silent: true } : {}),
      ...(options.screenHint ? { screenHint: options.screenHint } : {}),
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

  async function startStepUp(options: {
    redirect: string
    action?: StepUpAction
    expectedUid?: string
    scope?: string
    maxAge?: number
  }): Promise<void> {
    if (import.meta.server)
      return
    const action = options.action ?? 'request_deletion'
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
      purpose: 'step_up',
      stepUpAction: action,
      ...(options.expectedUid ? { expectedUid: options.expectedUid } : {}),
    })

    const url = buildOidcAuthorizeUrl({
      authOrigin,
      clientId,
      redirectUri,
      resource: financeOrigin,
      scope: options.scope ?? 'openid account:deletion:read account:deletion:write',
      state,
      codeChallenge,
      prompt: 'login',
      maxAge: options.maxAge ?? 300,
    })
    window.location.assign(url)
  }

  async function trySilentLogin(redirect?: string): Promise<boolean> {
    if (import.meta.server || typeof window === 'undefined' || typeof document === 'undefined')
      return false
    if (getStored()?.accessToken)
      return false
    if (SILENT_SKIP_PATHS.has(normalizeRoutePath(window.location.pathname)))
      return false
    if (!hasAuthHintCookie(document.cookie))
      return false
    if (readAutoLoginFlag())
      return false

    writeAutoLoginFlag('attempted')
    const targetRedirect = redirect ?? `${window.location.pathname}${window.location.search}${window.location.hash}`
    await startLogin({ redirect: targetRedirect, prompt: 'none' })
    return true
  }

  function consumeSilentError(state: string): string | null {
    const flow = consumeOidcFlowState(state)
    if (!flow?.silent)
      return null
    return getSafeLoginRedirect(flow.redirect)
  }

  function consumeErrorFlow(state: string): { redirect: string, silent: boolean, screenHint?: 'login' | 'signup' } | null {
    const flow = consumeOidcFlowState(state)
    if (!flow)
      return null
    return {
      redirect: getSafeLoginRedirect(flow.redirect),
      silent: flow.silent === true,
      screenHint: flow.screenHint,
    }
  }

  function appendStepUpQuery(redirect: string, action: StepUpAction): string {
    try {
      const parsed = new URL(redirect, window.location.origin)
      parsed.searchParams.set('step_up', action)
      return `${parsed.pathname}${parsed.search}${parsed.hash}`
    }
    catch {
      return redirect
    }
  }

  async function completeCallback(params: { code: string, state: string }): Promise<{
    redirect: string
    silent?: boolean
    purpose?: 'login' | 'step_up'
    stepUpAction?: StepUpAction
  }> {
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
    const safeRedirect = getSafeLoginRedirect(flow.redirect)
    const expiresAt = typeof tokens.expires_in === 'number'
      ? Date.now() + tokens.expires_in * 1000
      : (decodeJwtExpMs(tokens.access_token) ?? Date.now() + 3600_000)

    if (flow.purpose === 'step_up') {
      const action = flow.stepUpAction ?? 'request_deletion'
      let actualUid = (tokens.id_token ? decodeJwtSub(tokens.id_token) : null)
        ?? decodeJwtSub(tokens.access_token)
      if (!actualUid) {
        const info = await fetchOidcUserInfo({ authOrigin, accessToken: tokens.access_token })
        actualUid = info.sub
      }
      if (!actualUid)
        throw new Error('未能校验当前身份，请重试')
      if (flow.expectedUid && actualUid !== flow.expectedUid)
        throw new Error('重新验证的账号与当前登录账号不一致，请使用当前账号重试')

      saveStepUpToken({
        action,
        uid: actualUid,
        accessToken: tokens.access_token,
        expiresAt,
      })
      return {
        redirect: appendStepUpQuery(safeRedirect, action),
        silent: false,
        purpose: 'step_up',
        stepUpAction: action,
      }
    }

    clearAutoLoginFlag()

    setSession({
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token || '',
      expiresAt,
    })
    return { redirect: safeRedirect, silent: flow.silent === true, purpose: 'login' }
  }

  function redirectToLogout(postLogoutPath = '/login'): void {
    if (import.meta.server || typeof window === 'undefined')
      return
    writeAutoLoginFlag('logged_out')
    const url = buildOidcLogoutUrl({
      authOrigin,
      clientId,
      postLogoutRedirectUri: `${window.location.origin}${postLogoutPath}`,
    })
    window.location.assign(url)
  }

  return {
    getSession,
    refreshSession: refreshFromServer,
    setSession,
    clearSession,
    startLogin,
    startStepUp,
    trySilentLogin,
    consumeSilentError,
    consumeErrorFlow,
    completeCallback,
    redirectToLogout,
  }
}
