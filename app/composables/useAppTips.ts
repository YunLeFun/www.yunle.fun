/**
 * 应用投币 / 支持榜 composable。
 *
 * - 对接 account-api 的 `tip` / `getAppSupport` / `getTipLeaderboard`
 * - 投币：1 云币/次，每应用每日上限 2 次（服务端封顶 + 幂等）
 * - 投币成功后刷新全局云币余额（useCoin）
 */

export interface AppSupport {
  appId: string
  /** 累计收到的云币（热度） */
  totalCoins: number
  /** 支持者人数 */
  supporterCount: number
  tipCount: number
  /** 当前用户是否支持过 */
  tippedByMe: boolean
  /** 当前用户累计投入 */
  myCoins: number
}

export interface TipResult {
  balance: number
  tipped: number
  slot: number
  /** 今日对该应用还可投币次数 */
  remainingToday: number
  isNewSupporter: boolean
  deduped: boolean
}

export interface LeaderboardItem {
  appId: string
  totalCoins: number
  supporterCount: number
  tipCount: number
}

const TIPS_CACHE_TTL_MS = 30_000
const TIPS_CACHE_MAX_ENTRIES = 128

const appSupportCache = new Map<string, { value: AppSupport, expiresAt: number }>()
const appSupportInflight = new Map<string, Promise<AppSupport | null>>()
const leaderboardCache = new Map<number, { value: LeaderboardItem[], expiresAt: number }>()
const leaderboardInflight = new Map<number, Promise<LeaderboardItem[]>>()

export function clearAppTipsClientCache(): void {
  appSupportCache.clear()
  appSupportInflight.clear()
  leaderboardCache.clear()
  leaderboardInflight.clear()
}

function setBoundedSupportCache(key: string, value: AppSupport): void {
  if (appSupportCache.size >= TIPS_CACHE_MAX_ENTRIES && !appSupportCache.has(key)) {
    const oldestKey = appSupportCache.keys().next().value
    if (oldestKey !== undefined)
      appSupportCache.delete(oldestKey)
  }
  appSupportCache.set(key, { value, expiresAt: Date.now() + TIPS_CACHE_TTL_MS })
}

export function useAppTips() {
  const callRest = useYunleRest()
  const { user } = useTcbAuth()
  const coin = useCoin()

  /** 读取某应用支持详情（公开；登录时带「我是否支持过」） */
  async function getAppSupport(appId: string, options: { bypassCache?: boolean } = {}): Promise<AppSupport | null> {
    if (import.meta.server || !appId)
      return null

    const cacheKey = `${user.value?.id || 'anon'}:${appId}`
    if (!options.bypassCache) {
      const hit = appSupportCache.get(cacheKey)
      if (hit) {
        if (Date.now() < hit.expiresAt)
          return hit.value
        appSupportCache.delete(cacheKey)
      }
      const existing = appSupportInflight.get(cacheKey)
      if (existing)
        return existing
    }

    const promise = (async () => {
      try {
        const result = await callRest<AppSupport | null>(
          `/v1/billing/tips/apps/${encodeURIComponent(appId)}`,
          { method: 'GET', requiresAuth: false },
        )
        if (result)
          setBoundedSupportCache(cacheKey, result)
        return result
      }
      catch (err) {
        console.warn('[useAppTips] getAppSupport failed:', err)
        return null
      }
    })().finally(() => {
      if (appSupportInflight.get(cacheKey) === promise)
        appSupportInflight.delete(cacheKey)
    })

    appSupportInflight.set(cacheKey, promise)
    return promise
  }

  /** 投币（需登录）。失败抛错（余额不足 / 已达上限 / 给自己投币等）。 */
  async function tip(appId: string): Promise<TipResult> {
    if (!user.value || import.meta.server)
      throw new Error('请先登录')
    const result = await callRest<TipResult>(
      '/v1/billing/tips',
      { method: 'POST', body: { appId }, requiresAuth: true },
    )
    const suffix = `:${appId}`
    for (const key of appSupportCache.keys()) {
      if (key.endsWith(suffix))
        appSupportCache.delete(key)
    }
    leaderboardCache.clear()
    notifyWalletChange()
    await coin.refresh({ force: true })
    return result
  }

  /** 应用支持榜（公开，按热度倒序） */
  async function getLeaderboard(limit = 20, options: { bypassCache?: boolean } = {}): Promise<LeaderboardItem[]> {
    if (import.meta.server)
      return []

    if (!options.bypassCache) {
      const hit = leaderboardCache.get(limit)
      if (hit) {
        if (Date.now() < hit.expiresAt)
          return hit.value
        leaderboardCache.delete(limit)
      }
      const existing = leaderboardInflight.get(limit)
      if (existing)
        return existing
    }

    const promise = (async () => {
      try {
        const result = await callRest<{ items: LeaderboardItem[] }>(
          '/v1/billing/tips/leaderboard',
          { method: 'GET', query: { limit }, requiresAuth: false },
        )
        leaderboardCache.set(limit, { value: result.items, expiresAt: Date.now() + TIPS_CACHE_TTL_MS })
        return result.items
      }
      catch (err) {
        console.warn('[useAppTips] getLeaderboard failed:', err)
        return []
      }
    })().finally(() => {
      if (leaderboardInflight.get(limit) === promise)
        leaderboardInflight.delete(limit)
    })

    leaderboardInflight.set(limit, promise)
    return promise
  }

  return { getAppSupport, tip, getLeaderboard }
}
