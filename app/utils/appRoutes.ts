import type { AppRecord } from '~/types/app'
import { resolveCanonicalProductSlug } from '#shared/config/products'
import { getMyAppEditPath, MY_APPS_NEW_PATH, MY_APPS_PATH } from '#shared/utils/app-routing'

export { getMyAppEditPath, MY_APPS_NEW_PATH, MY_APPS_PATH }

/** 官方市场短名统一入口：全部规范路径位于 `/apps/:slug`（别名归一至旗舰短名）。 */
export function getOfficialEntryPath(slug: string): string {
  const canonicalProduct = resolveCanonicalProductSlug(slug)
  if (canonicalProduct)
    return `/apps/${canonicalProduct}`
  return `/apps/${encodeURIComponent(slug)}`
}

/** 官网详情归属到规范路径；没有市场短名的作者作品保留 `/u/:owner/apps/:slug`。 */
export function getAppDetailPath(app: Pick<AppRecord, 'slug'> & Partial<Pick<AppRecord, 'ownerLogin' | 'marketShortName'>>) {
  if (app.marketShortName)
    return getOfficialEntryPath(app.marketShortName)
  const slug = encodeURIComponent(app.slug)
  return app.ownerLogin
    ? `/u/${encodeURIComponent(app.ownerLogin.toLowerCase())}/apps/${slug}`
    : getOfficialEntryPath(app.slug)
}

export function matchesAppOwner(app: Pick<AppRecord, 'ownerLogin'>, ownerLogin: string) {
  return app.ownerLogin.toLowerCase() === ownerLogin.toLowerCase()
}

export function matchesOwnerSession(
  user: { id?: string | null, login?: string | null } | null | undefined,
  ownerLogin?: string,
): boolean {
  if (!user || !ownerLogin)
    return false
  const target = ownerLogin.toLowerCase()
  return [user.login, user.id].some(value => value?.toLowerCase() === target)
}

/** 应用更新日志站内统一入口。 */
export function getAppChangelogPath(slug: string) {
  const canonicalProduct = resolveCanonicalProductSlug(slug)
  if (canonicalProduct)
    return `/apps/${canonicalProduct}/changelog`
  return `/apps/${encodeURIComponent(slug)}/changelog`
}
