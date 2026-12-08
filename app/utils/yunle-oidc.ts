import type { AuthFetch } from '@yunlefun/auth/client'
import type { AuthPrompt, AuthScreenHint } from '@yunlefun/auth/protocol'
import { AuthTokenError, AuthVerificationError, exchangeAuthCode, fetchUserInfo } from '@yunlefun/auth/client'
import {
  buildAuthorizationUrl,
  buildLogoutUrl,
  decodeJwtExpMs,
  derivePkceChallenge,
  generateRandomBase64Url,
  hasAuthHintCookie,
  isPlaceholderAuthEmail,
  isSilentAuthError,
  YLF_AUTH_HINT_COOKIE,
} from '@yunlefun/auth/protocol'

export {
  decodeJwtExpMs,
  derivePkceChallenge,
  hasAuthHintCookie,
  isPlaceholderAuthEmail,
  isSilentAuthError,
  YLF_AUTH_HINT_COOKIE,
}

export type StepUpAction = 'request_deletion'

export interface OidcFlowState {
  state: string
  verifier: string
  redirect: string
  createdAt: number
  silent?: boolean
  screenHint?: AuthScreenHint
  purpose?: 'login' | 'step_up'
  stepUpAction?: StepUpAction
  expectedUid?: string
}

export interface StepUpTokenRecord {
  action: StepUpAction
  uid: string
  accessToken: string
  expiresAt: number
}

export interface OidcTokenResponse {
  access_token: string
  refresh_token?: string
  id_token?: string
  token_type?: string
  expires_in?: number
  scope?: string
}

export interface OidcUserInfo {
  sub: string
  name?: string | null
  email?: string | null
  email_verified?: boolean
  phone_number?: string | null
  phone_number_verified?: boolean
  picture?: string | null
}

export interface AuthSecuritySummary {
  hasPassword: boolean
  passkeyCount: number
  passkeyEnabled: boolean
  passwordEnabled: boolean
}

const OIDC_FLOW_STORAGE_KEY = 'ylf_oidc_pkce_v1'
const OIDC_FLOW_TTL_MS = 10 * 60_000
const STEP_UP_TOKEN_STORAGE_KEY = 'ylf_oidc_step_up_v1'
const STEP_UP_MAX_TTL_MS = 270_000
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

function toIssuer(authOrigin: string): string {
  return `${authOrigin.replace(/\/+$/, '')}/api/auth`
}

function isLocalhostUrl(raw: string | undefined): boolean {
  if (!raw)
    return false
  try {
    return LOOPBACK_HOSTS.has(new URL(raw).hostname.toLowerCase())
  }
  catch {
    return false
  }
}

export function generatePkceVerifier(byteLength = 32): string {
  return generateRandomBase64Url(byteLength)
}

export function generateOidcState(): string {
  return generateRandomBase64Url(24)
}

export function saveOidcFlowState(
  flow: OidcFlowState,
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined = typeof sessionStorage === 'undefined' ? undefined : sessionStorage,
): void {
  if (!storage)
    return
  try {
    const existing = readOidcFlows(storage).filter(item => Date.now() - item.createdAt < OIDC_FLOW_TTL_MS && item.state !== flow.state)
    existing.push(flow)
    storage.setItem(OIDC_FLOW_STORAGE_KEY, JSON.stringify(existing.slice(-5)))
  }
  catch {
    // Ignore restricted sessionStorage errors cleanly; callback will surface missing state.
  }
}

function readOidcFlows(
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
): OidcFlowState[] {
  try {
    const raw = storage.getItem(OIDC_FLOW_STORAGE_KEY)
    if (!raw)
      return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed))
      return []
    return parsed.filter((item): item is OidcFlowState =>
      Boolean(item && typeof item === 'object'
        && typeof item.state === 'string'
        && typeof item.verifier === 'string'
        && typeof item.redirect === 'string'
        && typeof item.createdAt === 'number'
        && (item.silent === undefined || typeof item.silent === 'boolean')
        && (item.screenHint === undefined || item.screenHint === 'login' || item.screenHint === 'signup')
        && (item.purpose === undefined || item.purpose === 'login' || item.purpose === 'step_up')
        && (item.stepUpAction === undefined || item.stepUpAction === 'request_deletion')
        && (item.expectedUid === undefined || typeof item.expectedUid === 'string')),
    )
  }
  catch {
    return []
  }
}

export function consumeOidcFlowState(
  state: string,
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined = typeof sessionStorage === 'undefined' ? undefined : sessionStorage,
): OidcFlowState | null {
  if (!storage || !state)
    return null
  try {
    const flows = readOidcFlows(storage)
    const now = Date.now()
    const match = flows.find(item => item.state === state && now - item.createdAt < OIDC_FLOW_TTL_MS) ?? null
    const remaining = flows.filter(item => item.state !== state && now - item.createdAt < OIDC_FLOW_TTL_MS)
    if (remaining.length)
      storage.setItem(OIDC_FLOW_STORAGE_KEY, JSON.stringify(remaining))
    else
      storage.removeItem(OIDC_FLOW_STORAGE_KEY)
    return match
  }
  catch {
    return null
  }
}

export function buildOidcAuthorizeUrl(params: {
  authOrigin: string
  clientId: string
  redirectUri: string
  resource: string
  scope?: string
  state: string
  codeChallenge: string
  prompt?: string
  screenHint?: AuthScreenHint
  maxAge?: number
}): string {
  const allowLocalhostHttp = isLocalhostUrl(params.authOrigin)
    || isLocalhostUrl(params.redirectUri)
    || isLocalhostUrl(params.resource)
  const raw = buildAuthorizationUrl({
    issuer: toIssuer(params.authOrigin),
    clientId: params.clientId,
    redirectUri: params.redirectUri,
    resource: params.resource,
    scope: params.scope || 'openid profile email offline_access',
    state: params.state,
    codeChallenge: params.codeChallenge,
    prompt: params.prompt as AuthPrompt | undefined,
    screenHint: params.screenHint,
    allowLocalhostHttp,
  })
  if (typeof params.maxAge === 'number' && Number.isInteger(params.maxAge) && params.maxAge >= 0) {
    const url = new URL(raw)
    url.searchParams.set('max_age', String(params.maxAge))
    return url.toString()
  }
  return raw
}

export function decodeJwtSub(token: string): string | null {
  try {
    const parts = token.split('.')
    if (parts.length !== 3 || !parts[1])
      return null
    const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const pad = normalized.length % 4
    const padded = pad ? `${normalized}${'='.repeat(4 - pad)}` : normalized
    const json = atob(padded)
    const payload = JSON.parse(json) as { sub?: unknown }
    return typeof payload.sub === 'string' && payload.sub.trim() ? payload.sub.trim() : null
  }
  catch {
    return null
  }
}

export function saveStepUpToken(
  input: { action: StepUpAction, uid: string, accessToken: string, expiresAt?: number | null },
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined = typeof sessionStorage === 'undefined' ? undefined : sessionStorage,
): void {
  if (!storage || !input.uid.trim() || !input.accessToken.trim())
    return
  const maxAllowedExpiry = Date.now() + STEP_UP_MAX_TTL_MS
  const expiresAt = typeof input.expiresAt === 'number' && Number.isFinite(input.expiresAt)
    ? Math.min(input.expiresAt, maxAllowedExpiry)
    : maxAllowedExpiry
  try {
    const record: StepUpTokenRecord = {
      action: input.action,
      uid: input.uid.trim(),
      accessToken: input.accessToken.trim(),
      expiresAt,
    }
    storage.setItem(STEP_UP_TOKEN_STORAGE_KEY, JSON.stringify(record))
  }
  catch {
    // Ignore restricted sessionStorage errors.
  }
}

export function readStepUpToken(
  action: StepUpAction,
  expectedUid?: string | null,
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined = typeof sessionStorage === 'undefined' ? undefined : sessionStorage,
): StepUpTokenRecord | null {
  if (!storage)
    return null
  try {
    const raw = storage.getItem(STEP_UP_TOKEN_STORAGE_KEY)
    if (!raw)
      return null
    const parsed = JSON.parse(raw) as Partial<StepUpTokenRecord> | null
    if (!parsed
      || parsed.action !== action
      || typeof parsed.uid !== 'string' || !parsed.uid.trim()
      || typeof parsed.accessToken !== 'string' || !parsed.accessToken.trim()
      || typeof parsed.expiresAt !== 'number' || !Number.isFinite(parsed.expiresAt)) {
      storage.removeItem(STEP_UP_TOKEN_STORAGE_KEY)
      return null
    }
    if (Date.now() >= parsed.expiresAt) {
      storage.removeItem(STEP_UP_TOKEN_STORAGE_KEY)
      return null
    }
    if (expectedUid && parsed.uid !== expectedUid.trim())
      return null
    return {
      action: parsed.action,
      uid: parsed.uid,
      accessToken: parsed.accessToken,
      expiresAt: parsed.expiresAt,
    }
  }
  catch {
    return null
  }
}

export function consumeStepUpToken(
  action: StepUpAction,
  expectedUid?: string | null,
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined = typeof sessionStorage === 'undefined' ? undefined : sessionStorage,
): StepUpTokenRecord | null {
  const token = readStepUpToken(action, expectedUid, storage)
  if (token)
    clearStepUpToken(storage)
  return token
}

export function clearStepUpToken(
  storage: Pick<Storage, 'removeItem'> | undefined = typeof sessionStorage === 'undefined' ? undefined : sessionStorage,
): void {
  if (!storage)
    return
  try {
    storage.removeItem(STEP_UP_TOKEN_STORAGE_KEY)
  }
  catch {
    // Ignore restricted sessionStorage errors.
  }
}

export function buildOidcLogoutUrl(params: {
  authOrigin: string
  clientId: string
  postLogoutRedirectUri?: string
}): string {
  const allowLocalhostHttp = isLocalhostUrl(params.authOrigin)
    || isLocalhostUrl(params.postLogoutRedirectUri)
  return buildLogoutUrl({
    issuer: toIssuer(params.authOrigin),
    clientId: params.clientId,
    postLogoutRedirectUri: params.postLogoutRedirectUri,
    allowLocalhostHttp,
  })
}

export async function exchangeOidcCode(params: {
  authOrigin: string
  clientId: string
  redirectUri: string
  resource: string
  code: string
  codeVerifier: string
  fetchFn?: typeof fetch
}): Promise<OidcTokenResponse> {
  const allowLocalhostHttp = isLocalhostUrl(params.authOrigin)
    || isLocalhostUrl(params.redirectUri)
    || isLocalhostUrl(params.resource)
  try {
    const tokens = await exchangeAuthCode({
      issuer: toIssuer(params.authOrigin),
      clientId: params.clientId,
      redirectUri: params.redirectUri,
      resource: params.resource,
      code: params.code,
      codeVerifier: params.codeVerifier,
    }, {
      fetch: params.fetchFn as AuthFetch | undefined,
      allowLocalhostHttp,
    })
    return {
      access_token: tokens.accessToken,
      ...(tokens.refreshToken ? { refresh_token: tokens.refreshToken } : {}),
      ...(tokens.idToken ? { id_token: tokens.idToken } : {}),
      ...(tokens.tokenType ? { token_type: tokens.tokenType } : {}),
      ...(tokens.expiresIn !== undefined ? { expires_in: tokens.expiresIn } : {}),
      ...(tokens.scope ? { scope: tokens.scope } : {}),
    }
  }
  catch (err) {
    if (err instanceof AuthTokenError)
      throw new Error(err.description || err.code || '登录授权码交换失败')
    throw err
  }
}

export async function fetchOidcUserInfo(params: {
  authOrigin: string
  accessToken: string
  fetchFn?: typeof fetch
}): Promise<OidcUserInfo> {
  try {
    const verified = await fetchUserInfo(params.accessToken, {
      issuer: toIssuer(params.authOrigin),
      fetch: params.fetchFn as AuthFetch | undefined,
      allowLocalhostHttp: isLocalhostUrl(params.authOrigin),
    })
    const rawPicture = typeof verified.raw?.picture === 'string' ? verified.raw.picture.trim() : ''
    const picture = verified.picture ?? (rawPicture.startsWith('cloud://') ? rawPicture : null)
    return {
      sub: verified.userId,
      name: verified.name ?? verified.nickname ?? null,
      email: verified.email ?? null,
      email_verified: verified.emailVerified,
      phone_number: verified.phoneNumber ?? null,
      phone_number_verified: verified.phoneNumberVerified,
      picture,
    }
  }
  catch (err) {
    if (err instanceof AuthVerificationError)
      throw new Error(err.statusCode === 401 ? '登录态已失效，请重新登录' : '未能获取账号信息')
    throw new Error('登录态已失效，请重新登录')
  }
}

export async function fetchSecuritySummary(params: {
  authOrigin: string
  accessToken: string
  fetchFn?: typeof fetch
}): Promise<AuthSecuritySummary | null> {
  const origin = params.authOrigin.replace(/\/+$/, '')
  const token = params.accessToken.trim()
  if (!origin || !token)
    return null
  const requester = params.fetchFn ?? fetch
  try {
    const response = await requester(`${origin}/account/security/summary`, {
      method: 'GET',
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!response.ok)
      return null
    const data = await response.json().catch(() => null) as Record<string, unknown> | null
    if (!data
      || typeof data.hasPassword !== 'boolean'
      || typeof data.passkeyCount !== 'number'
      || !Number.isInteger(data.passkeyCount)
      || data.passkeyCount < 0
      || typeof data.passkeyEnabled !== 'boolean'
      || typeof data.passwordEnabled !== 'boolean') {
      return null
    }
    return {
      hasPassword: data.hasPassword,
      passkeyCount: data.passkeyCount,
      passkeyEnabled: data.passkeyEnabled,
      passwordEnabled: data.passwordEnabled,
    }
  }
  catch {
    return null
  }
}
