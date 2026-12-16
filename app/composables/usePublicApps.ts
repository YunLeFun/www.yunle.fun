import type { AppRecord } from '~/types/app'
import { isOfficialOwner } from '~/config'
import { withPublicDescription } from '~/utils/public-app-description'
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
      return response.items.filter(app => app.isOfficial === true || isOfficialOwner(app.ownerLogin)).map(withPublicDescription)
    }

    if (import.meta.client)
      return getCachedOfficialApps(fetchApps, options)

    return fetchApps()
  }

  return {
    getOfficialApps,
  }
}
