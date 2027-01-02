import type { AppRecord, MyWorkshopOverview, WorkshopAccess, WorkshopPublicInfo, WorkshopSurface } from '~/types/app'
import { matchesAppOwner, matchesOwnerSession } from '~/utils/appRoutes'
import {
  clearOwnedAppsClientCache,
  getCachedOwnedApp,
  getOwnedAppsCacheGeneration,
  seedOwnedAppsCache,
} from '~/utils/owned-apps-client'
import {
  clearPublicAppsClientCache,
  getCachedPublicApp,
  getCachedUserApps,
} from '~/utils/public-apps-client'
import { resolveFinanceOrigin } from '~/utils/yunle-finance-http'
import { usePublicApps } from './usePublicApps'

interface WorkshopManagement {
  workshop: WorkshopPublicInfo & { ownerUid: string }
  pending: unknown[]
  guests: unknown[]
  blocked: unknown[]
}

interface WorkshopView {
  surface: 'workshop'
  access: WorkshopAccess
  workshop: WorkshopPublicInfo
  apps: AppRecord[]
}

function buildWorkshopOverview(
  mineResponse: { management: WorkshopManagement | null },
  joinedResponse: { items: WorkshopPublicInfo[] },
  views: WorkshopView[],
): MyWorkshopOverview {
  const ownedWorkshop = mineResponse.management?.workshop
  const viewById = new Map(views.map(view => [view.workshop._id, view]))

  const toSurface = (
    workshop: WorkshopPublicInfo,
    expectedAccess: 'active' | 'owner',
  ): WorkshopSurface => {
    const view = viewById.get(workshop._id)
    return {
      access: view?.access === 'owner' || view?.access === 'active'
        ? view.access
        : expectedAccess,
      workshop: view?.workshop || workshop,
      apps: view?.apps || [],
    }
  }

  const owned = ownedWorkshop
    ? {
        ...toSurface(ownedWorkshop, 'owner'),
        guestCount: mineResponse.management?.guests.length || 0,
        pendingCount: mineResponse.management?.pending.length || 0,
      }
    : null

  return {
    owned,
    joined: joinedResponse.items
      .filter(workshop => workshop._id !== ownedWorkshop?._id)
      .map(workshop => toSurface(workshop, 'active')),
  }
}

/**
 * 应用数据管理 composable
 * 读取和下架统一走应用平台服务端；浏览器端直连 `https://api.yunle.fun/v1/*`，SSR 走同进程 `/api/apps-platform/*`。
 */
export function useApps() {
  const auth = useYunleAuthClient()
  const { user } = useTcbAuth()
  const requestFetch = useRequestFetch()
  const config = useRuntimeConfig()
  const apiOrigin = resolveFinanceOrigin(config.public.financeOrigin).replace(/\/+$/, '')
  const useDirect = import.meta.client && Boolean(apiOrigin)
  const { getOfficialApps } = usePublicApps()

  /**
   * 获取当前用户的所有应用
   */
  async function getMyApps(): Promise<AppRecord[]> {
    const currentUser = user.value
    if (!currentUser)
      return []
    const generation = getOwnedAppsCacheGeneration()
    const headers = await authorizationHeaders()
    const response = useDirect
      ? await requestFetch<{ items: AppRecord[] }>(`${apiOrigin}/v1/apps/mine`, {
          headers,
          timeout: 10_000,
          retry: 0,
        })
      : await requestFetch<{ items: AppRecord[] }>('/api/apps-platform/mine', { headers })
    if (import.meta.client && user.value?.id === currentUser.id && generation === getOwnedAppsCacheGeneration())
      seedOwnedAppsCache(currentUser.id, response.items)
    return response.items
  }

  /**
   * 根据用户名获取该用户的所有公开应用
   */
  async function getUserApps(ownerLogin: string, options: { bypassCache?: boolean } = {}): Promise<AppRecord[]> {
    const fetchUserApps = async (): Promise<AppRecord[]> => {
      try {
        const response = useDirect
          ? await requestFetch<{ ownerLogin: string, items: AppRecord[] }>(
              `${apiOrigin}/v1/markets/personal/${encodeURIComponent(ownerLogin)}`,
              { timeout: 5_000, retry: 1 },
            )
          : await requestFetch<{ items: AppRecord[] }>('/api/apps-platform/personal', {
              query: { login: ownerLogin },
            })
        return response.items
      }
      catch (error) {
        // apps.yunle.fun 无法仅凭 login 解析“尚未发布过应用”的用户，主页按空列表展示。
        if (errorStatus(error) === 404)
          return []
        throw error
      }
    }

    if (import.meta.client)
      return getCachedUserApps(ownerLogin, fetchUserApps, options)

    return fetchUserApps()
  }

  /**
   * 根据 slug 获取公开应用详情（公开详情页 / 榜单用）
   */
  async function getAppBySlug(slug: string, ownerLogin?: string, options: { bypassCache?: boolean } = {}): Promise<AppRecord | null> {
    // 所有者可读取自己的私有应用；其他访客只能读该空间的公开投影。
    if (ownerLogin) {
      if (matchesOwnerSession(user.value, ownerLogin)) {
        const mine = await getMyAppBySlug(slug, options)
        return mine && matchesAppOwner(mine, ownerLogin) ? mine : null
      }
      const apps = await getUserApps(ownerLogin, options)
      return apps.find(app => app.isPublic && app.slug === slug && matchesAppOwner(app, ownerLogin)) || null
    }

    const fetchPublicApp = async (): Promise<AppRecord | null> => {
      try {
        const response = useDirect
          ? await requestFetch<{ app: AppRecord }>(
              `${apiOrigin}/v1/apps/public/${encodeURIComponent(slug)}`,
              { timeout: 5_000, retry: 1 },
            )
          : await requestFetch<{ app: AppRecord }>(
              `/api/apps-platform/public/${encodeURIComponent(slug)}`,
            )
        return response.app
      }
      catch (error) {
        if (errorStatus(error) === 404) {
          const reasonCode = errorReasonCode(error)
          if (reasonCode === 'delisted' || reasonCode === 'suspended') {
            throw createError({
              statusCode: 410,
              message: reasonCode === 'suspended' ? '该应用已暂停访问' : '该应用已下架，暂不可访问',
              data: {
                code: reasonCode === 'suspended' ? 'APP_SUSPENDED' : 'APP_DELISTED',
                reasonCode,
              },
            })
          }
          return null
        }
        throw error
      }
    }

    if (import.meta.client)
      return getCachedPublicApp(slug, fetchPublicApp, options)

    return fetchPublicApp()
  }

  /**
   * 获取当前用户自己的应用（按 slug，含私有），用于 owner 场景。
   */
  async function getMyAppBySlug(slug: string, options: { bypassCache?: boolean } = {}): Promise<AppRecord | null> {
    const currentUser = user.value
    if (!currentUser)
      return null
    const normalizedSlug = slug.trim()
    if (!normalizedSlug)
      return null

    const fetchMyApp = async (): Promise<AppRecord | null> => {
      const headers = await authorizationHeaders()
      try {
        const response = useDirect
          ? await requestFetch<{ app: AppRecord }>(
              `${apiOrigin}/v1/apps/mine/${encodeURIComponent(normalizedSlug)}`,
              {
                headers,
                timeout: 10_000,
                retry: 0,
              },
            )
          : await requestFetch<{ app: AppRecord }>(
              `/api/apps-platform/mine/${encodeURIComponent(normalizedSlug)}`,
              { headers },
            )
        return response.app ?? null
      }
      catch (error) {
        if (errorStatus(error) === 404)
          return null
        throw error
      }
    }

    if (import.meta.client)
      return getCachedOwnedApp(currentUser.id, normalizedSlug, fetchMyApp, options)

    return fetchMyApp()
  }

  /**
   * 根据文档 ID 获取应用详情（主键查询，立即一致，无索引延迟）
   */
  async function getAppById(id: string): Promise<AppRecord | null> {
    if (user.value) {
      const mine = (await getMyApps()).find(app => app._id === id)
      if (mine)
        return mine
    }
    return getAppBySlug(id)
  }

  /**
   * 获取本人拥有和已加入的私人工坊，以及当前账号在其中有权查看的应用。
   */
  async function getMyWorkshops(): Promise<MyWorkshopOverview> {
    if (!user.value)
      return { owned: null, joined: [] }
    const headers = await authorizationHeaders()
    if (!useDirect)
      return requestFetch<MyWorkshopOverview>('/api/apps-platform/workshops', { headers })

    const [mineResponse, joinedResponse] = await Promise.all([
      requestFetch<{ management: WorkshopManagement | null }>(`${apiOrigin}/v1/workshops/mine`, {
        headers,
        timeout: 10_000,
        retry: 0,
      }),
      requestFetch<{ items: WorkshopPublicInfo[] }>(`${apiOrigin}/v1/workshops/joined`, {
        headers,
        timeout: 10_000,
        retry: 0,
      }),
    ])
    const ownedWorkshop = mineResponse.management?.workshop
    const summaries = [
      ...(ownedWorkshop ? [ownedWorkshop] : []),
      ...joinedResponse.items,
    ]
    const uniqueSummaries = Array.from(
      new Map(summaries.map(workshop => [workshop._id, workshop])).values(),
    )
    const views = await Promise.all(
      uniqueSummaries.map(workshop =>
        requestFetch<WorkshopView>(
          `${apiOrigin}/v1/workshops/${encodeURIComponent(workshop._id)}`,
          { headers, timeout: 10_000, retry: 0 },
        ),
      ),
    )
    return buildWorkshopOverview(mineResponse, joinedResponse, views)
  }

  async function authorizationHeaders(): Promise<Record<string, string>> {
    const { data } = await auth.getSession()
    const accessToken = data?.session?.access_token
    if (!accessToken)
      throw new Error('请先登录')
    return { Authorization: `Bearer ${accessToken}` }
  }

  /** 下架而不删除身份，市场短名仍归原应用所有。 */
  async function deleteApp(id: string, writeVersion?: string): Promise<void> {
    const headers: Record<string, string> = {
      ...(await authorizationHeaders()),
      ...(writeVersion ? { 'If-Match': `"${writeVersion}"` } : {}),
    }
    if (!useDirect) {
      await requestFetch(`/api/apps-platform/${encodeURIComponent(id)}`, { method: 'DELETE', headers })
      clearPublicAppsClientCache()
      clearOwnedAppsClientCache()
      return
    }

    if (!headers['If-Match']) {
      const owned = (await getMyApps()).find(app => app._id === id)
      if (owned?.writeVersion)
        headers['If-Match'] = `"${owned.writeVersion}"`
    }
    await requestFetch(`${apiOrigin}/v1/apps/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers,
      timeout: 10_000,
      retry: 0,
    })
    clearPublicAppsClientCache()
    clearOwnedAppsClientCache()
  }

  return {
    getMyApps,
    getOfficialApps,
    getUserApps,
    getAppById,
    getAppBySlug,
    getMyAppBySlug,
    getMyWorkshops,
    deleteApp,
  }
}

function errorReasonCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object')
    return undefined
  const record = error as Record<string, unknown>
  const outer = record.data && typeof record.data === 'object' ? record.data as Record<string, unknown> : undefined
  const nested = outer?.data && typeof outer.data === 'object' ? outer.data as Record<string, unknown> : undefined
  const reason = outer?.reasonCode ?? nested?.reasonCode
  return typeof reason === 'string' ? reason.toLowerCase() : undefined
}

function errorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object')
    return
  const record = error as Record<string, unknown>
  if (typeof record.statusCode === 'number')
    return record.statusCode
  if (typeof record.status === 'number')
    return record.status
  const response = record.response
  if (response && typeof response === 'object') {
    const status = (response as Record<string, unknown>).status
    return typeof status === 'number' ? status : undefined
  }
}
