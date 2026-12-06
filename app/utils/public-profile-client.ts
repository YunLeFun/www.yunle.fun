import type { UserProfile } from '~/types/social'

export type PublicProfileBackend = 'shanghai' | 'guangzhou'
export type PublicProfileLookup = { identifier: string } | { userId: string } | { login: string }

export interface PublicProfileQuery {
  login?: string
  userId?: string
}

export type PublicProfileRawFetch = (
  url: string,
  init: Record<string, unknown>,
) => Promise<{ ok?: boolean, status: number, _data?: unknown }>

export interface PublicProfileDirectOptions {
  apiOrigin: string
  backend: PublicProfileBackend
  fetchRaw?: PublicProfileRawFetch
}

export interface CachedPublicProfileOptions extends PublicProfileDirectOptions {
  bypassCache?: boolean
  useCache?: boolean
}

const LOGIN_PATTERN = /^[a-z][\w-]{2,24}$/i
const DIRECT_TIMEOUT_MS = 5_000
const CLIENT_CACHE_FRESH_MS = 30_000
const CLIENT_CACHE_MAX_ENTRIES = 128

interface ClientCacheEntry {
  profile: UserProfile
  expiresAt: number
}

const profileCache = new Map<string, ClientCacheEntry>()
const uidToLogin = new Map<string, string>()
const profileInflight = new Map<string, Promise<UserProfile | null>>()

export function clearPublicProfileClientCache(): void {
  profileCache.clear()
  uidToLogin.clear()
  profileInflight.clear()
}

function setCacheEntry(key: string, entry: ClientCacheEntry): void {
  if (profileCache.size >= CLIENT_CACHE_MAX_ENTRIES && !profileCache.has(key)) {
    const oldestKey = profileCache.keys().next().value
    if (oldestKey !== undefined)
      profileCache.delete(oldestKey)
  }
  profileCache.set(key, entry)
}

export function seedPublicProfileCache(profile: UserProfile): void {
  if (!profile || typeof profile.userId !== 'string' || !profile.userId)
    return
  const expiresAt = Date.now() + CLIENT_CACHE_FRESH_MS
  const entry: ClientCacheEntry = { profile, expiresAt }
  const prevLogin = uidToLogin.get(profile.userId)
  const nextLogin = typeof profile.login === 'string' && profile.login.trim()
    ? profile.login.trim().toLowerCase()
    : null

  if (prevLogin && prevLogin !== nextLogin)
    profileCache.delete(`login:${prevLogin}`)

  setCacheEntry(`uid:${profile.userId}`, entry)
  if (nextLogin) {
    uidToLogin.set(profile.userId, nextLogin)
    setCacheEntry(`login:${nextLogin}`, entry)
  }
  else {
    uidToLogin.delete(profile.userId)
  }
}

function readFreshCache(lookup: PublicProfileLookup): UserProfile | undefined {
  const now = Date.now()
  const readKey = (key: string): UserProfile | undefined => {
    const hit = profileCache.get(key)
    if (!hit)
      return undefined
    if (now >= hit.expiresAt) {
      profileCache.delete(key)
      return undefined
    }
    return hit.profile
  }

  if ('userId' in lookup)
    return readKey(`uid:${lookup.userId}`)
  if ('login' in lookup)
    return readKey(`login:${lookup.login.trim().toLowerCase()}`)
  const id = lookup.identifier.trim()
  if (LOGIN_PATTERN.test(id))
    return readKey(`login:${id.toLowerCase()}`)
  return readKey(`uid:${id}`)
}

function inflightKey(lookup: PublicProfileLookup, backend: PublicProfileBackend, apiOrigin: string): string {
  const base = `${backend}:${apiOrigin}`
  if ('userId' in lookup)
    return `${base}:uid:${lookup.userId}`
  if ('login' in lookup)
    return `${base}:login:${lookup.login.trim().toLowerCase()}`
  return `${base}:id:${lookup.identifier.trim()}`
}

export async function fetchPublicProfileDirect(
  query: PublicProfileQuery,
  options: PublicProfileDirectOptions,
): Promise<UserProfile | null> {
  const origin = options.apiOrigin.replace(/\/+$/, '')
  const rawFetch: PublicProfileRawFetch = options.fetchRaw
    ?? ((url, init) => ($fetch.raw as unknown as PublicProfileRawFetch)(url, init))

  if (options.backend === 'guangzhou') {
    const response = await rawFetch(`${origin}/v1/account/profiles`, {
      query,
      redirect: 'error',
      retry: 0,
      timeout: DIRECT_TIMEOUT_MS,
      ignoreResponseError: true,
    })
    if (response.status === 404)
      return null
    const data = response._data as UserProfile | undefined
    if (response.status !== 200 || !data || typeof data.userId !== 'string')
      throw new Error('Invalid Guangzhou public profile response')
    return data
  }

  const response = await rawFetch(`${origin}/account-api`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { action: 'getProfile', ...query },
    retry: 0,
    timeout: DIRECT_TIMEOUT_MS,
    ignoreResponseError: true,
  })
  if (response.status === 200 && response._data === null)
    return null
  const data = response._data as UserProfile | undefined
  if (response.status !== 200 || !data || typeof data.userId !== 'string')
    throw new Error('Invalid public profile response')
  return data
}

export async function resolvePublicProfileDirect(
  lookup: PublicProfileLookup,
  options: PublicProfileDirectOptions,
): Promise<UserProfile | null> {
  if ('login' in lookup)
    return fetchPublicProfileDirect({ login: lookup.login }, options)
  if ('userId' in lookup)
    return fetchPublicProfileDirect({ userId: lookup.userId }, options)

  const identifier = lookup.identifier.trim()
  if (!identifier)
    return null
  if (!LOGIN_PATTERN.test(identifier))
    return fetchPublicProfileDirect({ userId: identifier }, options)

  return (await fetchPublicProfileDirect({ login: identifier }, options))
    ?? fetchPublicProfileDirect({ userId: identifier }, options)
}

export async function getCachedPublicProfileDirect(
  lookup: PublicProfileLookup,
  options: CachedPublicProfileOptions,
): Promise<UserProfile | null> {
  const useCache = options.useCache !== false
  if (useCache && !options.bypassCache) {
    const cached = readFreshCache(lookup)
    if (cached)
      return cached
  }

  const key = inflightKey(lookup, options.backend, options.apiOrigin.replace(/\/+$/, ''))
  if (useCache && !options.bypassCache) {
    const existing = profileInflight.get(key)
    if (existing)
      return existing
  }

  const promise = resolvePublicProfileDirect(lookup, options)
    .then((profile) => {
      if (useCache && profile)
        seedPublicProfileCache(profile)
      return profile
    })
    .finally(() => {
      if (profileInflight.get(key) === promise)
        profileInflight.delete(key)
    })

  if (useCache && !options.bypassCache)
    profileInflight.set(key, promise)

  return promise
}
