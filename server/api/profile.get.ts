import type { PublicProfileLookup } from '../utils/public-profile'
import type { UserProfile } from '~/types/social'
import { resolvePublicProfile } from '../utils/public-profile'
import { fetchPublicProfileCached } from '../utils/public-profile-cache'

const UPSTREAM_TIMEOUT_MS = 5_000

function firstQueryString(value: unknown): string {
  const candidate = Array.isArray(value) ? value[0] : value
  return typeof candidate === 'string' ? candidate.trim() : ''
}

function buildCacheKey(backend: 'shanghai' | 'guangzhou', upstreamBase: string, lookup: PublicProfileLookup): string {
  if ('identifier' in lookup)
    return `${backend}:${upstreamBase}:identifier:${lookup.identifier}`
  if ('userId' in lookup)
    return `${backend}:${upstreamBase}:userId:${lookup.userId}`
  return `${backend}:${upstreamBase}:login:${lookup.login.toLowerCase()}`
}

/**
 * SSR 代理：服务端取用户公开资料，用于 /u/[login] 的 SSR 与 SEO/OG。
 *
 * 由服务端选择上海公开资料函数或广州只读入口。
 * 路由参数是公开 identifier：优先按合法 login 查询，否则/查不到时按 uid 查询。
 * 该接口是公开资料的唯一 Web 读取边界，不依赖浏览器 CloudBase 登录态。
 */
export default defineEventHandler(async (event): Promise<UserProfile> => {
  setResponseHeader(event, 'cache-control', 'no-store')
  const query = getQuery(event)
  const identifier = firstQueryString(query.identifier)
  const login = firstQueryString(query.login)
  const userId = firstQueryString(query.userId)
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
  const backend = config.publicProfileBackend
  if (backend !== 'shanghai' && backend !== 'guangzhou')
    throw createError({ statusCode: 503, message: '公开用户资料读取来源未配置' })
  if (backend === 'shanghai' && !config.accountApiHttpUrl)
    throw createError({ statusCode: 503, message: '公开用户资料服务未配置' })

  const upstreamBase = backend === 'shanghai' ? config.accountApiHttpUrl : 'https://api.yunle.fun/v1/account/profiles'
  const cacheKey = buildCacheKey(backend, upstreamBase, lookup)

  let profile: UserProfile | null
  try {
    profile = await fetchPublicProfileCached(event, cacheKey, () =>
      resolvePublicProfile(lookup, async (profileQuery) => {
        if (backend === 'shanghai') {
          return $fetch<UserProfile | null>(config.accountApiHttpUrl, {
            method: 'POST',
            body: { action: 'getProfile', ...profileQuery },
            timeout: UPSTREAM_TIMEOUT_MS,
            retry: 1,
          })
        }
        const response = await $fetch.raw<UserProfile>('https://api.yunle.fun/v1/account/profiles', {
          query: profileQuery,
          redirect: 'error',
          retry: 0,
          timeout: UPSTREAM_TIMEOUT_MS,
          ignoreResponseError: true,
        })
        if (response.status === 404)
          return null
        if (response.status !== 200 || !response._data || typeof response._data.userId !== 'string')
          throw new Error('Invalid Guangzhou public profile response')
        return response._data
      }))
  }
  catch (error) {
    console.error('[profile-api] public profile request failed', backend)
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

  setResponseHeader(event, 'cache-control', 'public, max-age=15, s-maxage=30, stale-while-revalidate=120')
  return profile
})
