import type { AppRecord } from '~/types/app'
import { isFallbackAppRecord } from '~/config/app-landings'

const CLIENT_CACHE_FRESH_MS = 60_000
const PUBLIC_APP_CACHE_MAX_ENTRIES = 128
const USER_APPS_CACHE_MAX_ENTRIES = 64

interface OfficialAppsEntry {
  apps: AppRecord[]
  expiresAt: number
}

interface PublicAppEntry {
  app: AppRecord
  expiresAt: number
}

interface UserAppsEntry {
  apps: AppRecord[]
  expiresAt: number
}

let cacheGeneration = 0
let officialAppsEntry: OfficialAppsEntry | null = null
let officialAppsInflight: Promise<AppRecord[]> | null = null

const publicAppCache = new Map<string, PublicAppEntry>()
const publicAppInflight = new Map<string, Promise<AppRecord | null>>()

const userAppsCache = new Map<string, UserAppsEntry>()
const userAppsInflight = new Map<string, Promise<AppRecord[]>>()

function setBoundedEntry<T>(map: Map<string, T>, key: string, value: T, maxEntries: number): void {
  if (map.size >= maxEntries && !map.has(key)) {
    const oldestKey = map.keys().next().value
    if (oldestKey !== undefined)
      map.delete(oldestKey)
  }
  map.set(key, value)
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase()
}

export function clearPublicAppsClientCache(): void {
  cacheGeneration += 1
  officialAppsEntry = null
  officialAppsInflight = null
  publicAppCache.clear()
  publicAppInflight.clear()
  userAppsCache.clear()
  userAppsInflight.clear()
}

/**
 * Seeds the client cache for an individual public app using only authoritative identifiers
 * (`_id`, `marketShortName`, and an optional verified lookup key such as the resolved route slug).
 * Never blindly seeds ambiguous raw `app.slug` values or static `official-*` fallback records.
 */
export function seedPublicAppCache(app: AppRecord, verifiedLookupKey?: string): void {
  if (!app || app.isPublic === false || isFallbackAppRecord(app))
    return
  const entry: PublicAppEntry = {
    app,
    expiresAt: Date.now() + CLIENT_CACHE_FRESH_MS,
  }
  const idKey = typeof app._id === 'string' ? normalizeKey(app._id) : ''
  if (idKey)
    setBoundedEntry(publicAppCache, idKey, entry, PUBLIC_APP_CACHE_MAX_ENTRIES)

  const shortKey = typeof app.marketShortName === 'string' ? normalizeKey(app.marketShortName) : ''
  if (shortKey)
    setBoundedEntry(publicAppCache, shortKey, entry, PUBLIC_APP_CACHE_MAX_ENTRIES)

  const verifiedKey = typeof verifiedLookupKey === 'string' ? normalizeKey(verifiedLookupKey) : ''
  if (verifiedKey)
    setBoundedEntry(publicAppCache, verifiedKey, entry, PUBLIC_APP_CACHE_MAX_ENTRIES)
}

export function seedOfficialAppsCache(apps: AppRecord[]): void {
  const realApps = apps.filter(app => app && !isFallbackAppRecord(app))
  officialAppsEntry = {
    apps: realApps,
    expiresAt: Date.now() + CLIENT_CACHE_FRESH_MS,
  }
  for (const app of realApps)
    seedPublicAppCache(app)
}

export async function getCachedOfficialApps(
  fetcher: () => Promise<AppRecord[]>,
  options: { bypassCache?: boolean } = {},
): Promise<AppRecord[]> {
  if (!options.bypassCache && officialAppsEntry && Date.now() < officialAppsEntry.expiresAt)
    return officialAppsEntry.apps

  if (!options.bypassCache && officialAppsInflight)
    return officialAppsInflight

  const generation = cacheGeneration
  const promise = fetcher()
    .then((apps) => {
      if (generation === cacheGeneration)
        seedOfficialAppsCache(apps)
      return apps
    })
    .finally(() => {
      if (officialAppsInflight === promise)
        officialAppsInflight = null
    })

  officialAppsInflight = promise
  return promise
}

export async function getCachedPublicApp(
  lookupKey: string,
  fetcher: () => Promise<AppRecord | null>,
  options: { bypassCache?: boolean } = {},
): Promise<AppRecord | null> {
  const key = normalizeKey(lookupKey)
  if (!key)
    return null

  if (!options.bypassCache) {
    const hit = publicAppCache.get(key)
    if (hit) {
      if (Date.now() < hit.expiresAt)
        return hit.app
      publicAppCache.delete(key)
    }

    const existing = publicAppInflight.get(key)
    if (existing)
      return existing
  }

  const generation = cacheGeneration
  const promise = fetcher()
    .then((app) => {
      if (app && generation === cacheGeneration)
        seedPublicAppCache(app, key)
      return app
    })
    .finally(() => {
      if (publicAppInflight.get(key) === promise)
        publicAppInflight.delete(key)
    })

  publicAppInflight.set(key, promise)
  return promise
}

export async function getCachedUserApps(
  ownerLogin: string,
  fetcher: () => Promise<AppRecord[]>,
  options: { bypassCache?: boolean } = {},
): Promise<AppRecord[]> {
  const key = normalizeKey(ownerLogin)
  if (!key)
    return []

  if (!options.bypassCache) {
    const hit = userAppsCache.get(key)
    if (hit) {
      if (Date.now() < hit.expiresAt)
        return hit.apps
      userAppsCache.delete(key)
    }

    const existing = userAppsInflight.get(key)
    if (existing)
      return existing
  }

  const generation = cacheGeneration
  const promise = fetcher()
    .then((apps) => {
      if (generation === cacheGeneration) {
        const realApps = apps.filter(app => app && !isFallbackAppRecord(app))
        setBoundedEntry(
          userAppsCache,
          key,
          { apps: realApps, expiresAt: Date.now() + CLIENT_CACHE_FRESH_MS },
          USER_APPS_CACHE_MAX_ENTRIES,
        )
        for (const app of realApps)
          seedPublicAppCache(app)
      }
      return apps
    })
    .finally(() => {
      if (userAppsInflight.get(key) === promise)
        userAppsInflight.delete(key)
    })

  userAppsInflight.set(key, promise)
  return promise
}
