import type { AppRecord } from '~/types/app'
import { CURATED_PRODUCT_SLUGS, resolveCanonicalProductSlug } from '#shared/config/products'
import {
  isConfirmedAppRemovalError,
  isRemovedPublicationStatus,
} from '#shared/utils/app-availability'
import { isOfficialOwner } from '~/config'
import { getCachedOfficialApps } from '~/utils/public-apps-client'
import { resolveFinanceOrigin } from '~/utils/yunle-finance-http'

/**
 * 公开应用目录（匿名可读）。
 *
 * - 服务端（SSR / 预渲染）走同进程 Nitro 端点 `/api/apps-platform/public`（带进程内 SWR 缓存与 `appsPlatformApiUrl` 服务端配置）。
 * - 浏览器端直连 `https://api.yunle.fun/v1/apps/public`（简单 GET、无 CORS 预检、HTTP/3），并带 60s 内存缓存与单飞去重。
 */
export function usePublicApps() {
  const requestFetch = useRequestFetch()
  const config = useRuntimeConfig()
  const apiOrigin = resolveFinanceOrigin(config.public.financeOrigin).replace(/\/+$/, '')

  /**
   * 获取所有官方账号发布的公开应用
   *
   * 开发者平台尚未上线，公开展示处只上架官方应用，普通用户暂不可自助发布。
   */
  async function getOfficialApps(options: { bypassCache?: boolean } = {}): Promise<AppRecord[]> {
    const fetchApps = async () => {
      const response = import.meta.client && apiOrigin
        ? await requestFetch<{ items: AppRecord[] }>(`${apiOrigin}/v1/apps/public`, {
            timeout: 5_000,
            retry: 1,
          })
        : await requestFetch<{ items: AppRecord[] }>('/api/apps-platform/public')
      return response.items.filter(app => app.isOfficial === true || isOfficialOwner(app.ownerLogin))
    }

    if (import.meta.client)
      return getCachedOfficialApps(fetchApps, options)

    return fetchApps()
  }

  /**
   * 针对公开列表缺失的精装旗舰短名，执行轻量级下架/暂停探测。
   * 仅当服务端明确返回移除状态或 403/410/451/404(delisted|suspended) 时将其标记为已移除；
   * 尚未入库的纯静态产品（普通 404）或上游临时故障均不会误杀 fallback 展示。
   */
  async function getRemovedCuratedSlugs(catalogApps: AppRecord[]): Promise<string[]> {
    const presentCanonical = new Set<string>()
    const removed = new Set<string>()

    for (const app of catalogApps) {
      const rawSlug = app.marketShortName?.trim().toLowerCase()
      const canonical = rawSlug ? resolveCanonicalProductSlug(rawSlug) : null
      if (!canonical)
        continue
      if (isRemovedPublicationStatus(app.publicationStatus)) {
        removed.add(canonical)
        continue
      }
      if (app.isPublic && (!app.publicationStatus || app.publicationStatus === 'published'))
        presentCanonical.add(canonical)
    }

    const missingSlugs = CURATED_PRODUCT_SLUGS.filter(
      slug => !presentCanonical.has(slug) && !removed.has(slug),
    )
    if (!missingSlugs.length)
      return Array.from(removed)

    await Promise.all(missingSlugs.map(async (slug) => {
      try {
        const response = import.meta.client && apiOrigin
          ? await requestFetch<{ app: AppRecord }>(`${apiOrigin}/v1/apps/public/${encodeURIComponent(slug)}`, {
              timeout: 4_000,
              retry: 0,
            })
          : await requestFetch<{ app: AppRecord }>(`/api/apps-platform/public/${encodeURIComponent(slug)}`, {
              timeout: 4_000,
              retry: 0,
            })
        if (isRemovedPublicationStatus(response.app?.publicationStatus))
          removed.add(slug)
      }
      catch (error) {
        if (isConfirmedAppRemovalError(error))
          removed.add(slug)
      }
    }))

    return Array.from(removed)
  }

  return {
    getOfficialApps,
    getRemovedCuratedSlugs,
  }
}
