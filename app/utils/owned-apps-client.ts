import type { AppRecord } from '~/types/app'
import { isFallbackAppRecord } from '~/config/app-landings'

const OWNED_APP_CACHE_FRESH_MS = 60_000
const OWNED_APP_CACHE_MAX_ENTRIES = 128

interface OwnedAppEntry {
  app: AppRecord
  expiresAt: number
}

let cacheGeneration = 0
const ownedAppCache = new Map<string, OwnedAppEntry>()
const ownedAppInflight = new Map<string, Promise<AppRecord | null>>()

function setBoundedEntry<T>(map: Map<string, T>, key: string, value: T, maxEntries: number): void {
  if (map.size >= maxEntries && !map.has(key)) {
    const oldestKey = map.keys().next().value
    if (oldestKey !== undefined)
      map.delete(oldestKey)
  }
  map.set(key, value)
}

function makeOwnedKey(userId: string, slug: string): string {
  const uid = userId.trim()
  const normalizedSlug = slug.trim().toLowerCase()
  if (!uid || !normalizedSlug)
    return ''
  return `${encodeURIComponent(uid)}:${normalizedSlug}`
}

export function getOwnedAppsCacheGeneration(): number {
  return cacheGeneration
}

export function clearOwnedAppsClientCache(): void {
  cacheGeneration += 1
  ownedAppCache.clear()
  ownedAppInflight.clear()
}

export function seedOwnedAppCache(userId: string, app: AppRecord, verifiedSlug?: string): void {
  if (!userId?.trim() || !app || isFallbackAppRecord(app))
    return

  const entry: OwnedAppEntry = {
    app,
    expiresAt: Date.now() + OWNED_APP_CACHE_FRESH_MS,
  }

  const slugKey = typeof app.slug === 'string' ? makeOwnedKey(userId, app.slug) : ''
  if (slugKey)
    setBoundedEntry(ownedAppCache, slugKey, entry, OWNED_APP_CACHE_MAX_ENTRIES)

  const verifiedKey = typeof verifiedSlug === 'string' ? makeOwnedKey(userId, verifiedSlug) : ''
  if (verifiedKey && verifiedKey !== slugKey)
    setBoundedEntry(ownedAppCache, verifiedKey, entry, OWNED_APP_CACHE_MAX_ENTRIES)
}

export function seedOwnedAppsCache(userId: string, apps: AppRecord[]): void {
  if (!userId?.trim())
    return
  for (const app of apps)
    seedOwnedAppCache(userId, app)
}

export async function getCachedOwnedApp(
  userId: string,
  slug: string,
  fetcher: () => Promise<AppRecord | null>,
  options: { bypassCache?: boolean } = {},
): Promise<AppRecord | null> {
  const key = makeOwnedKey(userId, slug)
  if (!key)
    return null

  if (!options.bypassCache) {
    const hit = ownedAppCache.get(key)
    if (hit) {
      if (Date.now() < hit.expiresAt)
        return hit.app
      ownedAppCache.delete(key)
    }

    const existing = ownedAppInflight.get(key)
    if (existing)
      return existing
  }

  const generation = cacheGeneration
  const promise = fetcher()
    .then((app) => {
      if (app && generation === cacheGeneration)
        seedOwnedAppCache(userId, app, slug)
      return app
    })
    .finally(() => {
      if (ownedAppInflight.get(key) === promise)
        ownedAppInflight.delete(key)
    })

  ownedAppInflight.set(key, promise)
  return promise
}
