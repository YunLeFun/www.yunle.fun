import type { H3Event } from 'h3'
import { createError, getHeader } from 'h3'
import { isFailureEnvelope, normalizeHttpBase, withRequestDeadline } from '../../shared/utils/http'

const UPSTREAM_TIMEOUT_MS = 5_000
const ACCOUNT_CODES: Record<number, readonly string[]> = {
  401: ['token_expired', 'unauthenticated', 'unauthorized'],
  403: ['forbidden'],
  404: ['not_found'],
  429: ['rate_limited'],
  503: ['account_access_unconfigured', 'service_unconfigured'],
}
const APP_CODES = ['APP_UNAVAILABLE', 'APP_DELISTED', 'APP_SUSPENDED']
const APP_REASONS = ['delisted', 'suspended']

const PASSTHROUGH_STATUS_MESSAGES: Record<number, string> = {
  400: '请求参数有误',
  401: '请先登录',
  403: '无权访问该资源',
  404: '请求的资源不存在',
  409: '操作状态冲突',
  410: '资源已移除',
  451: '资源不可用',
  412: '前置条件未满足',
  428: '需要进一步验证',
  429: '请求过于频繁，请稍后再试',
}

function upstreamStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object')
    return
  const record = error as Record<string, unknown>
  if (typeof record.statusCode === 'number')
    return record.statusCode
  if (typeof record.status === 'number')
    return record.status
  const response = record.response
  if (response && typeof response === 'object') {
    const status = (response as Record<string, unknown>).status
    return typeof status === 'number' ? status : undefined
  }
}

export function publicPlatformErrorData(error: unknown, status: number, accountOnly = false) {
  const outer = (error as { data?: { code?: unknown, reasonCode?: unknown, data?: { code?: unknown, reasonCode?: unknown } } } | null)?.data
  const appError = !accountOnly && [403, 404, 410, 451].includes(status)
  const codes = ACCOUNT_CODES[status] ?? []
  const code = [outer?.code, outer?.data?.code].find((v): v is string =>
    typeof v === 'string' && (codes.includes(v) || (appError && APP_CODES.includes(v))))
  const reasonCode = appError && [outer?.reasonCode, outer?.data?.reasonCode].find((v): v is string =>
    typeof v === 'string' && APP_REASONS.includes(v))
  if (code || reasonCode)
    return { ...(code && { code }), ...(reasonCode && { reasonCode }) }
}

function appsPlatformUrl(event: H3Event, path: string): string {
  const raw = String(useRuntimeConfig(event).appsPlatformApiUrl || '').trim()
  if (!raw)
    throw createError({ statusCode: 503, message: '云乐坊应用服务未配置' })
  const base = normalizeHttpBase(raw)
  if (!base)
    throw createError({ statusCode: 503, message: '云乐坊应用服务配置无效' })
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')
    || path.split('/').some(segment => /^(?:\.|%2e){1,2}$/i.test(segment))) {
    throw createError({ statusCode: 400, message: '请求路径无效' })
  }
  return base + path
}

export async function fetchAppsPlatform<T>(
  event: H3Event,
  path: string,
  accessToken?: string,
  method: 'GET' | 'DELETE' = 'GET',
  extraHeaders?: Record<string, string>,
): Promise<T> {
  const targetUrl = appsPlatformUrl(event, path)
  const headers: Record<string, string> = {}
  if (accessToken)
    headers.Authorization = `Bearer ${accessToken}`
  if (method === 'DELETE' && extraHeaders?.['If-Match'])
    headers['If-Match'] = extraHeaders['If-Match']

  let result: unknown
  try {
    result = await withRequestDeadline(UPSTREAM_TIMEOUT_MS, signal => $fetch(targetUrl, {
      method,
      headers: Object.keys(headers).length ? headers : undefined,
      credentials: 'omit',
      redirect: 'error',
      signal,
      retry: method === 'GET' ? 1 : 0,
    }))
  }
  catch (error) {
    const statusCode = upstreamStatus(error) ?? 502
    const data = publicPlatformErrorData(error, statusCode)
    if (statusCode === 503 && data?.code)
      throw createError({ statusCode, message: '云乐坊应用服务未配置', data })
    const message = PASSTHROUGH_STATUS_MESSAGES[statusCode]
    if (message)
      throw createError({ statusCode, message, ...(data && { data }) })
    throw createError({ statusCode: 502, message: '云乐坊应用服务暂时不可用' })
  }

  if (result == null || (typeof result === 'string' && !result.trim())) {
    if (method === 'DELETE')
      return result as T
    throw createError({ statusCode: 404, message: '请求的资源不存在' })
  }
  if (typeof result !== 'object' || Array.isArray(result) || isFailureEnvelope(result))
    throw createError({ statusCode: 502, message: '云乐坊应用服务暂时不可用' })
  return result as T
}

const PUBLIC_CACHE_FRESH_MS = 60_000
const PUBLIC_CACHE_STALE_MS = 300_000
const PUBLIC_CACHE_MAX_ENTRIES = 256

interface CachedEntry {
  value: unknown
  freshUntil: number
  staleUntil: number
}

const publicAppsCache = new Map<string, CachedEntry>()
const publicAppsInflight = new Map<string, Promise<unknown>>()

export function clearAppsPlatformCacheForTest(): void {
  publicAppsCache.clear()
  publicAppsInflight.clear()
}

function storePublicCache(key: string, value: unknown, freshMs: number, staleMs: number): void {
  const now = Date.now()
  if (publicAppsCache.size >= PUBLIC_CACHE_MAX_ENTRIES && !publicAppsCache.has(key)) {
    const oldestKey = publicAppsCache.keys().next().value
    if (oldestKey !== undefined)
      publicAppsCache.delete(oldestKey)
  }
  publicAppsCache.set(key, {
    value,
    freshUntil: now + freshMs,
    staleUntil: now + freshMs + staleMs,
  })
}

/**
 * 公开非个性化应用目录的进程内 SWR + 单飞去重缓存。
 *
 * - 命中新鲜缓存（默认 60s）直接返回，避免热实例重复打上游；
 * - 命中陈旧窗口（默认 300s）立即返回旧值并在后台单飞刷新；
 * - 并发缓存穿透共享同一上游请求，且绝不缓存失败响应。
 */
const CACHE_INVALIDATION_STATUSES = new Set([403, 404, 410, 451])

export async function fetchAppsPlatformCached<T>(
  event: H3Event,
  path: string,
  options: { freshMs?: number, staleMs?: number } = {},
): Promise<T> {
  const freshMs = options.freshMs ?? PUBLIC_CACHE_FRESH_MS
  const staleMs = options.staleMs ?? PUBLIC_CACHE_STALE_MS
  const key = appsPlatformUrl(event, path)
  const now = Date.now()
  const cached = publicAppsCache.get(key)

  const refresh = (): Promise<T> => {
    const existing = publicAppsInflight.get(key) as Promise<T> | undefined
    if (existing)
      return existing
    const promise = fetchAppsPlatform<T>(event, path)
      .then((value) => {
        storePublicCache(key, value, freshMs, staleMs)
        return value
      })
      .catch((error: unknown) => {
        const statusCode = upstreamStatus(error)
        if (statusCode && CACHE_INVALIDATION_STATUSES.has(statusCode))
          publicAppsCache.delete(key)
        throw error
      })
      .finally(() => {
        if (publicAppsInflight.get(key) === promise)
          publicAppsInflight.delete(key)
      })
    publicAppsInflight.set(key, promise)
    return promise
  }

  if (cached && now < cached.freshUntil)
    return cached.value as T

  if (cached && now < cached.staleUntil) {
    const backgroundRefresh = refresh().catch(() => {})
    const waitUntil = (event as H3Event & { waitUntil?: (promise: Promise<unknown>) => void }).waitUntil
    waitUntil?.(backgroundRefresh)
    return cached.value as T
  }

  return await refresh()
}

export async function requireAppsPlatformAccessToken(event: H3Event): Promise<string> {
  const authorization = getHeader(event, 'authorization')?.trim() || ''
  if (authorization) {
    const bearer = /^Bearer +([\w.~/+-]+=*)$/i.exec(authorization)?.[1]
    if (!bearer)
      throw createError({ statusCode: 401, message: '请先登录' })
    return bearer
  }

  try {
    const session = await getUserSession(event)
    const token = session.secure?.accessToken?.trim()
    if (token)
      return token
  }
  catch {
    throw createError({ statusCode: 502, message: '登录状态暂时不可用' })
  }
  throw createError({ statusCode: 401, message: '请先登录' })
}
