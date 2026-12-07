import type { H3Event } from 'h3'
import { createError, getHeader } from 'h3'

const UPSTREAM_TIMEOUT_MS = 5_000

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

function upstreamMessage(error: unknown): string | undefined {
  if (!error || typeof error !== 'object')
    return
  const record = error as Record<string, unknown>
  const data = record.data
  if (data && typeof data === 'object') {
    const message = (data as Record<string, unknown>).message
    if (typeof message === 'string')
      return message
  }
  return typeof record.message === 'string' ? record.message : undefined
}

function upstreamErrorData(error: unknown): { code?: string, reasonCode?: string } | undefined {
  if (!error || typeof error !== 'object')
    return undefined
  const record = error as Record<string, unknown>
  const outer = record.data && typeof record.data === 'object' ? record.data as Record<string, unknown> : undefined
  const nested = outer?.data && typeof outer.data === 'object' ? outer.data as Record<string, unknown> : undefined
  const code = typeof outer?.code === 'string'
    ? outer.code
    : (typeof nested?.code === 'string' ? nested.code : undefined)
  const reasonCode = typeof outer?.reasonCode === 'string'
    ? outer.reasonCode
    : (typeof nested?.reasonCode === 'string' ? nested.reasonCode : undefined)
  if (!code && !reasonCode)
    return undefined
  return {
    ...(code ? { code } : {}),
    ...(reasonCode ? { reasonCode } : {}),
  }
}

function appsPlatformUrl(event: H3Event, path: string): string {
  const base = String(useRuntimeConfig(event).appsPlatformApiUrl || '').replace(/\/+$/, '')
  if (!base)
    throw createError({ statusCode: 503, message: '云乐坊应用服务未配置' })
  return `${base}${path}`
}

const PASSTHROUGH_ERROR_STATUSES = new Set([400, 401, 403, 404, 409, 412, 428, 429])

export async function fetchAppsPlatform<T>(
  event: H3Event,
  path: string,
  accessToken?: string,
  method: 'GET' | 'DELETE' = 'GET',
  extraHeaders?: Record<string, string>,
): Promise<T> {
  const headers: Record<string, string> = {
    ...(extraHeaders || {}),
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  }
  try {
    return await $fetch<T>(appsPlatformUrl(event, path), {
      method,
      headers: Object.keys(headers).length ? headers : undefined,
      timeout: UPSTREAM_TIMEOUT_MS,
      retry: method === 'GET' ? 1 : 0,
    }) as T
  }
  catch (error) {
    const statusCode = upstreamStatus(error)
    if (statusCode && PASSTHROUGH_ERROR_STATUSES.has(statusCode)) {
      const data = upstreamErrorData(error)
      throw createError({
        statusCode,
        message: upstreamMessage(error) || '云乐坊应用请求失败',
        ...(data ? { data } : {}),
        cause: error,
      })
    }

    console.error('[apps-platform] upstream request failed', { path, statusCode })
    throw createError({
      statusCode: 502,
      message: '云乐坊应用服务暂时不可用',
      cause: error,
    })
  }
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
  const bearer = authorization.toLowerCase().startsWith('bearer ')
    ? authorization.slice(7).trim()
    : ''
  if (bearer)
    return bearer

  const session = await getUserSession(event)
  const accessToken = session.secure?.accessToken?.trim()
  if (accessToken)
    return accessToken

  throw createError({ statusCode: 401, message: '请先登录' })
}
