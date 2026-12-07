import type { FollowListResult, FollowRelation, FollowResult } from '~/types/social'

const EMPTY_RELATION: FollowRelation = { isFollowing: false, isFollowedBy: false }
const FOLLOW_CACHE_TTL_MS = 30_000
const FOLLOW_CACHE_MAX_ENTRIES = 128

const relationCache = new Map<string, { value: FollowRelation, expiresAt: number }>()
const relationInflight = new Map<string, Promise<FollowRelation>>()

export function clearFollowClientCache(): void {
  relationCache.clear()
  relationInflight.clear()
}

function setBoundedRelationCache(key: string, value: FollowRelation): void {
  if (relationCache.size >= FOLLOW_CACHE_MAX_ENTRIES && !relationCache.has(key)) {
    const oldestKey = relationCache.keys().next().value
    if (oldestKey !== undefined)
      relationCache.delete(oldestKey)
  }
  relationCache.set(key, { value, expiresAt: Date.now() + FOLLOW_CACHE_TTL_MS })
}

/**
 * 关注 / 粉丝 composable。
 *
 * - 对接 account-api 的 `followUser` / `unfollowUser` / `getRelation`
 * - 单向关注（微博 / B 站式），跨站平台级（uid 维度，与云币 / 会员一致）
 */
export function useFollow() {
  const callRest = useYunleRest()
  const { user } = useTcbAuth()

  /** 读取我与某用户的关系（公开；未登录均为 false） */
  async function getRelation(targetId: string, options: { bypassCache?: boolean } = {}): Promise<FollowRelation> {
    if (import.meta.server || !targetId)
      return { ...EMPTY_RELATION }

    const cacheKey = `${user.value?.id || 'anon'}:${targetId}`
    if (!options.bypassCache) {
      const hit = relationCache.get(cacheKey)
      if (hit) {
        if (Date.now() < hit.expiresAt)
          return { ...hit.value }
        relationCache.delete(cacheKey)
      }
      const existing = relationInflight.get(cacheKey)
      if (existing)
        return existing
    }

    const promise = (async () => {
      try {
        const result = await callRest<FollowRelation | null>(
          `/v1/social/relations/${encodeURIComponent(targetId)}`,
          { method: 'GET', requiresAuth: false },
        )
        const normalized = result ?? { ...EMPTY_RELATION }
        setBoundedRelationCache(cacheKey, normalized)
        return { ...normalized }
      }
      catch (err) {
        console.warn('[useFollow] getRelation failed:', err)
        return { ...EMPTY_RELATION }
      }
    })().finally(() => {
      if (relationInflight.get(cacheKey) === promise)
        relationInflight.delete(cacheKey)
    })

    relationInflight.set(cacheKey, promise)
    return promise
  }

  function invalidateRelation(targetId: string) {
    const uid = user.value?.id
    if (uid)
      relationCache.delete(`${uid}:${targetId}`)
    relationCache.delete(`anon:${targetId}`)
  }

  /** 关注（需登录，幂等）。失败抛错。 */
  async function follow(targetId: string): Promise<FollowResult> {
    if (!user.value || import.meta.server)
      throw new Error('请先登录')
    const result = await callRest<FollowResult>(
      `/v1/social/following/${encodeURIComponent(targetId)}`,
      { method: 'PUT', requiresAuth: true },
    )
    invalidateRelation(targetId)
    return result
  }

  /** 取关（需登录，幂等）。失败抛错。 */
  async function unfollow(targetId: string): Promise<FollowResult> {
    if (!user.value || import.meta.server)
      throw new Error('请先登录')
    const result = await callRest<FollowResult>(
      `/v1/social/following/${encodeURIComponent(targetId)}`,
      { method: 'DELETE', requiresAuth: true },
    )
    invalidateRelation(targetId)
    return result
  }

  /** 关注 / 粉丝列表分页（公开；登录时列表项带 isFollowing），失败返回空 */
  async function listRelations(
    action: 'listFollowing' | 'listFollowers',
    userId: string,
    params: { skip?: number, limit?: number } = {},
  ): Promise<FollowListResult> {
    const empty: FollowListResult = { items: [], nextSkip: null }
    if (import.meta.server || !userId)
      return empty
    const pathSegment = action === 'listFollowing' ? 'following' : 'followers'
    try {
      const result = await callRest<FollowListResult | null>(
        `/v1/social/users/${encodeURIComponent(userId)}/${pathSegment}`,
        { method: 'GET', query: { skip: params.skip ?? 0, limit: params.limit ?? 20 }, requiresAuth: false },
      )
      return result ?? empty
    }
    catch (err) {
      console.warn(`[useFollow] ${action} failed:`, err)
      return empty
    }
  }

  /** 某用户关注的人 */
  function listFollowing(userId: string, params?: { skip?: number, limit?: number }) {
    return listRelations('listFollowing', userId, params)
  }

  /** 某用户的粉丝 */
  function listFollowers(userId: string, params?: { skip?: number, limit?: number }) {
    return listRelations('listFollowers', userId, params)
  }

  return { getRelation, follow, unfollow, listFollowing, listFollowers }
}
