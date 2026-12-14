import type { User } from './auth/types'
import type { MyProfileInput, UserProfile } from '~/types/social'
import type { PublicProfileLookup } from '~/utils/public-profile-client'
import { isTestAccountFeatureRestriction } from '~/utils/account-feature-restriction'
import { getCachedPublicProfileDirect, seedPublicProfileCache } from '~/utils/public-profile-client'
import { resolveFinanceOrigin } from '~/utils/yunle-finance-http'

/**
 * 用户公开资料 composable。
 *
 * - 浏览器端直连 `api.yunle.fun`（含内存缓存 + 单飞去重 + 写入穿透），绕开 EdgeOne 云函数冷启/跨区回源；
 * - 服务端（SSR）保留同源 `/api/profile` 路径（带进程内 SWR 缓存），账号云函数处理本人资料同步。
 * - 资料是 Auth 的去规范化缓存，用于关注 / 粉丝等需要展示「他人身份」的场景
 *   （Auth 资料前端只能取自己，故落一张公开资料表）
 */
export function useUserProfile() {
  const callRest = useYunleRest()
  const config = useRuntimeConfig()
  const apiOrigin = resolveFinanceOrigin(config.public.financeOrigin).replace(/\/+$/, '')
  // Read shared auth state directly: useTcbAuth itself depends on this composable.
  const user = useState<User | null>('auth_user', () => null)
  const epoch = useState('auth_epoch', () => 0)
  const restrictedFor = useState<string | null>('profile_sync_restricted_uid', () => null)
  const syncRestricted = computed(() => !!user.value?.id && restrictedFor.value === user.value.id)

  function markSyncRestricted(uid?: string | null) {
    const target = uid ?? user.value?.id ?? null
    if (target)
      restrictedFor.value = target
  }

  /** 公开读取用户资料（按 uid 或 login，二选一），不存在返回 null */
  async function getProfile(
    params: { userId?: string, login?: string },
    options?: { bypassCache?: boolean, throwOnError?: boolean },
  ): Promise<UserProfile | null> {
    const userId = params.userId?.trim()
    const login = params.login?.trim()
    const lookup: PublicProfileLookup | null = userId
      ? { userId }
      : login
        ? { login }
        : null
    if (!lookup)
      return null

    try {
      if (import.meta.client && apiOrigin) {
        return await getCachedPublicProfileDirect(lookup, {
          apiOrigin,
          bypassCache: options?.bypassCache,
          useCache: true,
          fallbackSameOrigin: true,
        })
      }
      return await $fetch<UserProfile>('/api/profile', {
        query: options?.bypassCache ? { ...params, fresh: '1' } : params,
        retry: 0,
      })
    }
    catch (err) {
      const statusCode = (err as { statusCode?: number } | null)?.statusCode
      if (statusCode !== 404) {
        console.warn('[useUserProfile] getProfile failed:', err)
        if (options?.throwOnError)
          throw err
      }
      return null
    }
  }

  /** 同步本人公开资料（需登录；计数字段由服务端忽略），失败返回 null 不抛错 */
  async function upsertMyProfile(profile: MyProfileInput): Promise<UserProfile | null> {
    if (import.meta.server || syncRestricted.value || !user.value?.id)
      return null
    const uid = user.value.id
    const started = epoch.value
    try {
      const rawResult = await callRest<UserProfile | Record<string, unknown>>(
        '/v1/account/profiles/me',
        { method: 'PATCH', query: { restrictionResponse: 'v1' }, body: { ...profile }, requiresAuth: true },
      )
      if (epoch.value !== started || user.value?.id !== uid)
        return null
      if (isTestAccountFeatureRestriction(rawResult)) {
        markSyncRestricted(uid)
        return null
      }
      const result = rawResult as UserProfile
      if (result?.userId !== uid)
        throw new Error('公开资料同步响应无效')
      if (import.meta.client)
        seedPublicProfileCache(result)
      return result
    }
    catch (err) {
      console.warn('[useUserProfile] upsertMyProfile failed:', err)
      return null
    }
  }

  return { getProfile, upsertMyProfile, syncRestricted, markSyncRestricted }
}
