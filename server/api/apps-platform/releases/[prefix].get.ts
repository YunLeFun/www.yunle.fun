import type { H3Event } from 'h3'
import type { ClientReleaseManifest } from '#shared/utils/client-release-manifest'
import { createError, defineEventHandler, getRouterParam, setResponseHeader } from 'h3'
import {
  CLIENT_RELEASE_BASE_URL,
  isValidReleasePrefix,
  parseClientReleaseManifest,
} from '#shared/utils/client-release-manifest'
import { withRequestDeadline } from '#shared/utils/http'

const UPSTREAM_TIMEOUT_MS = 4_000
const CACHE_FRESH_MS = 60_000
const CACHE_STALE_MS = 300_000
const CACHE_MAX_ENTRIES = 128

interface CachedEntry {
  manifest: ClientReleaseManifest
  freshUntil: number
  staleUntil: number
}

const releaseCache = new Map<string, CachedEntry>()
const releaseInflight = new Map<string, Promise<ClientReleaseManifest>>()

export function clearClientReleaseCacheForTest(): void {
  releaseCache.clear()
  releaseInflight.clear()
}

function storeEntry(prefix: string, manifest: ClientReleaseManifest): void {
  const now = Date.now()
  if (releaseCache.size >= CACHE_MAX_ENTRIES && !releaseCache.has(prefix)) {
    const oldest = releaseCache.keys().next().value
    if (oldest !== undefined)
      releaseCache.delete(oldest)
  }
  releaseCache.set(prefix, {
    manifest,
    freshUntil: now + CACHE_FRESH_MS,
    staleUntil: now + CACHE_FRESH_MS + CACHE_STALE_MS,
  })
}

function upstreamStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object')
    return undefined
  const rec = error as Record<string, unknown>
  if (typeof rec.statusCode === 'number')
    return rec.statusCode
  if (typeof rec.status === 'number')
    return rec.status
  const resp = rec.response
  if (resp && typeof resp === 'object') {
    const status = (resp as Record<string, unknown>).status
    return typeof status === 'number' ? status : undefined
  }
  return undefined
}

async function fetchManifest(prefix: string): Promise<ClientReleaseManifest> {
  const targetUrl = `${CLIENT_RELEASE_BASE_URL}/${prefix}/clients-latest.json`
  let raw: unknown
  try {
    raw = await withRequestDeadline(UPSTREAM_TIMEOUT_MS, signal => $fetch<unknown>(targetUrl, {
      responseType: 'json',
      credentials: 'omit',
      redirect: 'error',
      retry: 0,
      signal,
    }))
  }
  catch (error) {
    if (upstreamStatus(error) === 404) {
      releaseCache.delete(prefix)
      throw createError({ statusCode: 404, message: '暂无客户端发布清单' })
    }
    throw createError({ statusCode: 502, message: '客户端发布清单暂时不可用' })
  }

  const parsed = parseClientReleaseManifest(raw, prefix)
  if (!parsed)
    throw createError({ statusCode: 502, message: '客户端发布清单暂时不可用' })
  storeEntry(prefix, parsed)
  return parsed
}

function refreshManifest(prefix: string): Promise<ClientReleaseManifest> {
  const existing = releaseInflight.get(prefix)
  if (existing)
    return existing
  const promise = fetchManifest(prefix).finally(() => {
    if (releaseInflight.get(prefix) === promise)
      releaseInflight.delete(prefix)
  })
  releaseInflight.set(prefix, promise)
  return promise
}

export default defineEventHandler(async (event) => {
  const prefix = (getRouterParam(event, 'prefix') || '').trim().toLowerCase()
  if (!isValidReleasePrefix(prefix))
    throw createError({ statusCode: 400, message: '分发标识无效' })

  const now = Date.now()
  const cached = releaseCache.get(prefix)

  if (cached && now < cached.freshUntil) {
    setResponseHeader(event, 'cache-control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=300')
    return { manifest: cached.manifest }
  }

  if (cached && now < cached.staleUntil) {
    const bg = refreshManifest(prefix).catch(() => {})
    const waitUntil = (event as H3Event & { waitUntil?: (promise: Promise<unknown>) => void }).waitUntil
    waitUntil?.(bg)
    // Never renew full downstream cache lifetime when serving stale content.
    setResponseHeader(event, 'cache-control', 'public, max-age=0, s-maxage=0, stale-while-revalidate=60')
    return { manifest: cached.manifest }
  }

  const manifest = await refreshManifest(prefix)
  setResponseHeader(event, 'cache-control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=300')
  return { manifest }
})
