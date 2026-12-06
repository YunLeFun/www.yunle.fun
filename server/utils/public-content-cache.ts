import type { H3Event } from 'h3'

const CONTENT_CACHE_FRESH_MS = 30_000
const CONTENT_CACHE_STALE_MS = 120_000
const CONTENT_CACHE_MAX_ENTRIES = 32

interface CachedContentEntry {
  value: unknown
  freshUntil: number
  staleUntil: number
}

const publicContentCache = new Map<string, CachedContentEntry>()
const publicContentInflight = new Map<string, Promise<unknown>>()

export function clearPublicContentCacheForTest(): void {
  publicContentCache.clear()
  publicContentInflight.clear()
}

function storePublicContentCache(key: string, value: unknown, freshMs: number, staleMs: number): void {
  const now = Date.now()
  if (publicContentCache.size >= CONTENT_CACHE_MAX_ENTRIES && !publicContentCache.has(key)) {
    const oldestKey = publicContentCache.keys().next().value
    if (oldestKey !== undefined)
      publicContentCache.delete(oldestKey)
  }
  publicContentCache.set(key, {
    value,
    freshUntil: now + freshMs,
    staleUntil: now + freshMs + staleMs,
  })
}

/**
 * 公共内容（公告 / 下载页）的进程内 SWR + 单飞去重缓存。
 *
 * - 命中新鲜缓存（默认 30s）直接返回，避免热实例重复回源 admin.yunle.fun；
 * - 命中陈旧窗口（默认 120s）立即返回旧值并在后台单飞刷新；
 * - 并发穿透共享同一次上游请求，绝不缓存 503/网络错误。
 */
export async function fetchPublicContentCached<T>(
  event: H3Event,
  key: string,
  fetcher: () => Promise<T>,
  options: { freshMs?: number, staleMs?: number } = {},
): Promise<T> {
  const freshMs = options.freshMs ?? CONTENT_CACHE_FRESH_MS
  const staleMs = options.staleMs ?? CONTENT_CACHE_STALE_MS
  const now = Date.now()
  const cached = publicContentCache.get(key)

  const refresh = (): Promise<T> => {
    const existing = publicContentInflight.get(key) as Promise<T> | undefined
    if (existing)
      return existing
    const promise = fetcher()
      .then((value) => {
        storePublicContentCache(key, value, freshMs, staleMs)
        return value
      })
      .finally(() => {
        if (publicContentInflight.get(key) === promise)
          publicContentInflight.delete(key)
      })
    publicContentInflight.set(key, promise)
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
