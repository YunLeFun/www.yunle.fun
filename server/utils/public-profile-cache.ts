import type { H3Event } from 'h3'
import type { UserProfile } from '~/types/social'

const PROFILE_CACHE_FRESH_MS = 30_000
const PROFILE_CACHE_STALE_MS = 120_000
const PROFILE_CACHE_MAX_ENTRIES = 512

interface CachedProfileEntry {
  value: UserProfile
  freshUntil: number
  staleUntil: number
}

const publicProfileCache = new Map<string, CachedProfileEntry>()
const publicProfileInflight = new Map<string, Promise<UserProfile | null>>()

export function clearPublicProfileCacheForTest(): void {
  publicProfileCache.clear()
  publicProfileInflight.clear()
}

function storePublicProfileCache(key: string, value: UserProfile, freshMs: number, staleMs: number): void {
  const now = Date.now()
  if (publicProfileCache.size >= PROFILE_CACHE_MAX_ENTRIES && !publicProfileCache.has(key)) {
    const oldestKey = publicProfileCache.keys().next().value
    if (oldestKey !== undefined)
      publicProfileCache.delete(oldestKey)
  }
  publicProfileCache.set(key, {
    value,
    freshUntil: now + freshMs,
    staleUntil: now + freshMs + staleMs,
  })
}

/**
 * 公开用户资料的进程内 SWR + 单飞去重缓存。
 *
 * - 命中新鲜缓存（默认 30s）直接返回，避免热实例重复回源；
 * - 命中陈旧窗口（默认 120s）立即返回旧值并在后台单飞刷新；
 * - 并发缓存穿透共享同一上游请求，且绝不缓存 null（404）或失败响应。
 */
export async function fetchPublicProfileCached(
  event: H3Event,
  key: string,
  fetcher: () => Promise<UserProfile | null>,
  options: { freshMs?: number, staleMs?: number } = {},
): Promise<UserProfile | null> {
  const freshMs = options.freshMs ?? PROFILE_CACHE_FRESH_MS
  const staleMs = options.staleMs ?? PROFILE_CACHE_STALE_MS
  const now = Date.now()
  const cached = publicProfileCache.get(key)

  const refresh = (): Promise<UserProfile | null> => {
    const existing = publicProfileInflight.get(key)
    if (existing)
      return existing
    const promise = fetcher()
      .then((value) => {
        if (value)
          storePublicProfileCache(key, value, freshMs, staleMs)
        return value
      })
      .finally(() => {
        if (publicProfileInflight.get(key) === promise)
          publicProfileInflight.delete(key)
      })
    publicProfileInflight.set(key, promise)
    return promise
  }

  if (cached && now < cached.freshUntil)
    return cached.value

  if (cached && now < cached.staleUntil) {
    const backgroundRefresh = refresh().catch(() => {})
    const waitUntil = (event as H3Event & { waitUntil?: (promise: Promise<unknown>) => void }).waitUntil
    waitUntil?.(backgroundRefresh)
    return cached.value
  }

  return await refresh()
}
