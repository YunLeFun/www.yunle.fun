import type { PublicProfileLookup } from '../utils/public-profile'
import type { UserProfile } from '~/types/social'
import { resolvePublicProfile } from '../utils/public-profile'
import { fetchPublicProfileCached } from '../utils/public-profile-cache'

const UPSTREAM_TIMEOUT_MS = 5_000

function firstQueryString(value: unknown): string {
  const candidate = Array.isArray(value) ? value[0] : value
  return typeof candidate === 'string' ? candidate.trim() : ''
}

function buildCacheKey(upstreamBase: string, lookup: PublicProfileLookup): string {
  if ('identifier' in lookup)
    return `${upstreamBase}:identifier:${lookup.identifier}`
  if ('userId' in lookup)
    return `${upstreamBase}:userId:${lookup.userId}`
  return `${upstreamBase}:login:${lookup.login.toLowerCase()}`
}

function resolveUpstreamOrigin(raw: unknown): string | null {
  if (typeof raw !== 'string')
    return null
  const trimmed = raw.trim().replace(/\/+$/, '')
  if (!trimmed)
    return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
      return null
    return parsed.origin
  }
  catch {
    return null
  }
}

/**
 * SSR 代理：服务端取用户公开资料，用于 /u/[login] 的 SSR 与 SEO/OG。
 *
 * 路由参数是公开 identifier：优先按合法 login 查询，否则/查不到时按 uid 查询。
 * 该接口是公开资料的服务端读取边界，不依赖浏览器登录态。
 */
export default defineEventHandler(async (event): Promise<UserProfile> => {
  setResponseHeader(event, 'cache-control', 'no-store')
  const query = getQuery(event)
  const identifier = firstQueryString(query.identifier)
  const login = firstQueryString(query.login)
  const userId = firstQueryString(query.userId)
  const fresh = firstQueryString(query.fresh) === '1'
  const lookup: PublicProfileLookup | null = identifier
    ? { identifier }
    : userId
      ? { userId }
      : login
        ? { login }
        : null

  if (!lookup) {
    throw createError({
      statusCode: 400,
      message: '缺少用户标识',
    })
  }

  const config = useRuntimeConfig(event)
  const upstreamOrigin = resolveUpstreamOrigin(config.public?.financeOrigin)
  if (!upstreamOrigin)
    throw createError({ statusCode: 503, message: '公开用户资料服务未配置' })

  const upstreamBase = `${upstreamOrigin}/v1/account/profiles`
  const cacheKey = buildCacheKey(upstreamBase, lookup)
  const loadProfile = () => resolvePublicProfile(lookup, async (profileQuery) => {
    const response = await $fetch.raw<UserProfile>(upstreamBase, {
      query: profileQuery,
      redirect: 'error',
      retry: 0,
      timeout: UPSTREAM_TIMEOUT_MS,
      ignoreResponseError: true,
    })
    if (response.status === 404)
      return null
    if (response.status !== 200 || !response._data || typeof response._data.userId !== 'string')
      throw new Error('Invalid public profile response')
    return response._data
  })

  let profile: UserProfile | null
  try {
    profile = fresh
      ? await loadProfile()
      : await fetchPublicProfileCached(event, cacheKey, loadProfile)
  }
  catch (error) {
    console.error('[profile-api] public profile request failed')
    throw createError({
      statusCode: 502,
      message: '公开用户资料服务暂时不可用',
      cause: error,
    })
  }

  if (!profile) {
    throw createError({
      statusCode: 404,
      message: '用户不存在',
    })
  }

  if (!fresh)
    setResponseHeader(event, 'cache-control', 'public, max-age=15, s-maxage=30, stale-while-revalidate=120')
  return profile
})
