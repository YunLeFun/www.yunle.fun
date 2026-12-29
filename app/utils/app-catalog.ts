import type { AppLandingConfig } from '~/config/app-landings'
import type { AppRecord } from '~/types/app'
import type { ExplorerApp } from '~/types/app-explorer'
import type { AppDetailMeta } from '~/utils/app-detail'
import {
  CURATED_PRODUCT_ALIASES,
  CURATED_PRODUCT_SLUGS,
  isCuratedProductSlug,
  resolveCanonicalProductSlug,
  resolveCuratedProductAlias,
  SSO_SLUG_ALIASES,
} from '#shared/config/products'
import { isRemovedPublicationStatus } from '#shared/utils/app-availability'
import { getAppChangelogSource } from '#shared/utils/app-changelog'
import { getAppLandingConfig, isFallbackAppRecord, resolveLandingClientOverrides } from '~/config/app-landings'
import { getPublicOfficialSlug } from '~/config/apps'
import { isSsoExplorerAppSlug } from '~/config/sso-explorer'
import { resolveAppDetailMeta, resolveAppEntry } from '~/utils/app-detail'
import { normalizeExplorerApps } from '~/utils/app-explorer'
import { getAppChangelogPath, getOfficialEntryPath } from '~/utils/appRoutes'

export type ExploreScope = 'all' | 'products' | 'apps'

export interface ProductCatalogItem {
  slug: string
  landing: AppLandingConfig
  record: AppRecord
  meta: AppDetailMeta
  isFallback: boolean
  badges: string[]
  primaryCta: {
    label: string
    to?: string
    href?: string
    external: boolean
    icon: string
  }
  detailPath: string
  changelogPath: string | null
}

export interface UnifiedExploreItem extends ExplorerApp {
  canonicalSlug: string
  canonicalPath: string
  catalogKind: 'product' | 'app'
  hasWebEntry: boolean
  primaryUrl: string | null
  isSso: boolean
  isFallback: boolean
  deliveryBadges: string[]
  searchText: string
}

function isRemovedRecord(app: Pick<AppRecord, 'publicationStatus'>): boolean {
  return isRemovedPublicationStatus(app.publicationStatus)
}

/**
 * 检查官方短名是否接入了统一账号（SSO），兼容公开市场短名与 OAuth appId 的已知别名（如 `yunjian` → `cms`）。
 */
export function isSsoCatalogApp(slug?: string | null): boolean {
  const normalized = slug?.trim().toLowerCase() ?? ''
  if (!normalized)
    return false
  if (isSsoExplorerAppSlug(normalized))
    return true
  const alias = SSO_SLUG_ALIASES.get(normalized)
  return Boolean(alias && isSsoExplorerAppSlug(alias))
}

/**
 * 严格判定一条记录是否能进入「云应用」即开即用广场：
 * - 必须是公开、已发布的官方市场短名记录；
 * - 排除精装 `/products` 产品及其别名；
 * - 必须存在可直接在浏览器打开的网页入口（自动排除 `pad` 等仅客户端应用）。
 */
export function isEligibleCloudApp(app: AppRecord): boolean {
  const officialSlug = getPublicOfficialSlug(app)
  if (!officialSlug)
    return false
  const canonicalSlug = resolveCuratedProductAlias(officialSlug)
  if (isCuratedProductSlug(canonicalSlug))
    return false
  return Boolean(resolveAppEntry(app).primaryUrl)
}

export function filterCloudApps(apps: AppRecord[]): AppRecord[] {
  return apps.filter(isEligibleCloudApp)
}

function resolveCatalogMeta(
  record: AppRecord,
  canonicalProduct: string | null,
  publicConfig?: Record<string, unknown>,
): AppDetailMeta {
  const clientOverrides = canonicalProduct && publicConfig
    ? resolveLandingClientOverrides(canonicalProduct, publicConfig)
    : undefined
  return resolveAppDetailMeta(record, { clientOverrides })
}

function buildProductBadges(meta: AppDetailMeta, landing: AppLandingConfig): string[] {
  const badges: string[] = []
  if (meta.clients.hasIosClient)
    badges.push('iOS')
  if (meta.clients.hasMacosClient)
    badges.push('macOS')
  if (meta.clients.hasWindowsClient)
    badges.push('Windows')
  if (meta.clients.hasAndroidClient)
    badges.push('Android')
  if (meta.clients.hasLinuxClient)
    badges.push('Linux')
  if (meta.clients.hasWebClient)
    badges.push('Web')
  for (const label of landing.deliveryBadges ?? []) {
    if (!badges.includes(label))
      badges.push(label)
  }
  return badges
}

export interface BuildCatalogOptions {
  removedSlugs?: Iterable<string>
}

/**
 * 构造 `/apps` 精装官方产品矩阵数据（真实记录优先，缺省时用静态 fallback 仅作展示，不写入缓存）。
 */
export function buildProductCatalogItems(
  realApps: AppRecord[],
  publicConfig?: Record<string, unknown>,
  options: BuildCatalogOptions = {},
): ProductCatalogItem[] {
  const realByCanonicalSlug = new Map<string, AppRecord>()
  const removedSlugs = new Set<string>()
  if (options.removedSlugs) {
    for (const slug of options.removedSlugs) {
      const canonical = resolveCanonicalProductSlug(slug)
      if (canonical)
        removedSlugs.add(canonical)
    }
  }

  for (const app of realApps) {
    const rawSlug = app.marketShortName?.trim().toLowerCase()
    if (!rawSlug)
      continue
    const canonicalProduct = resolveCanonicalProductSlug(rawSlug)
    if (!canonicalProduct)
      continue
    if (isRemovedRecord(app)) {
      removedSlugs.add(canonicalProduct)
      continue
    }
    if (getPublicOfficialSlug(app) && !realByCanonicalSlug.has(canonicalProduct))
      realByCanonicalSlug.set(canonicalProduct, app)
  }

  return CURATED_PRODUCT_SLUGS.flatMap((slug) => {
    const landing = getAppLandingConfig(slug)
    if (!landing || removedSlugs.has(slug))
      return []

    const realRecord = realByCanonicalSlug.get(slug)
    const record = realRecord ?? landing.fallbackRecord
    const meta = resolveCatalogMeta(record, slug, publicConfig)
    const detailPath = `/apps/${slug}`
    const changelogSource = getAppChangelogSource(slug)
    const changelogPath = changelogSource ? getAppChangelogPath(slug) : null
    const hasNativeEntry = meta.clients.hasNativeClients

    const primaryCta: ProductCatalogItem['primaryCta'] = landing.primaryActionLabel && meta.primaryUrl
      ? {
          label: landing.primaryActionLabel,
          href: meta.primaryUrl,
          external: true,
          icon: 'i-lucide-arrow-up-right',
        }
      : hasNativeEntry
        ? {
            label: '下载客户端',
            to: `${detailPath}#downloads`,
            external: false,
            icon: 'i-lucide-download',
          }
        : meta.primaryUrl
          ? {
              label: '打开网页版',
              href: meta.primaryUrl,
              external: true,
              icon: 'i-lucide-arrow-up-right',
            }
          : {
              label: '查看产品',
              to: detailPath,
              external: false,
              icon: 'i-lucide-arrow-right',
            }

    return [{
      slug,
      landing,
      record,
      meta,
      isFallback: isFallbackAppRecord(record),
      badges: buildProductBadges(meta, landing),
      primaryCta,
      detailPath,
      changelogPath,
    }]
  })
}

function getAliasesForSlug(canonicalSlug: string): string[] {
  const aliases: string[] = []
  for (const [alias, target] of CURATED_PRODUCT_ALIASES.entries()) {
    if (target === canonicalSlug)
      aliases.push(alias)
  }
  const ssoAlias = SSO_SLUG_ALIASES.get(canonicalSlug)
  if (ssoAlias)
    aliases.push(ssoAlias)
  return aliases
}

function buildSearchText(
  app: ExplorerApp,
  canonicalSlug: string,
  catalogKind: 'product' | 'app',
  badges: string[],
  landing?: AppLandingConfig | null,
): string {
  const aliases = getAliasesForSlug(canonicalSlug)
  const kindTerms = catalogKind === 'product'
    ? ['产品', 'product', 'official']
    : ['云应用', '应用', 'app', 'cloud']
  return [
    app.name,
    app.slug,
    canonicalSlug,
    ...aliases,
    landing?.tagline,
    landing?.eyebrowTag,
    app.tagline,
    app.description,
    app.categoryLabel,
    ...app.tags,
    ...badges,
    ...kindTerms,
  ]
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase('zh-CN')
}

/**
 * 构造 `/apps` 跨分层统一检索数据集（旗舰产品 + 云应用，按规范短名去重，真实记录优先，不写缓存、不恢复已下架作品）。
 */
export function buildUnifiedExploreItems(
  realApps: AppRecord[],
  publicConfig?: Record<string, unknown>,
  options: BuildCatalogOptions = {},
): UnifiedExploreItem[] {
  const removedProductSlugs = new Set<string>()
  if (options.removedSlugs) {
    for (const slug of options.removedSlugs) {
      const canonical = resolveCanonicalProductSlug(slug)
      if (canonical)
        removedProductSlugs.add(canonical)
    }
  }
  const seenSlugs = new Set<string>()
  const items: UnifiedExploreItem[] = []

  // 第一遍先收集所有已下架/暂停的规范产品短名，避免同产品别名（如 `merch`）仍被放行。
  for (const app of realApps) {
    const rawMarketSlug = app.marketShortName?.trim().toLowerCase()
    const maybeProduct = rawMarketSlug ? resolveCanonicalProductSlug(rawMarketSlug) : null
    if (maybeProduct && isRemovedRecord(app))
      removedProductSlugs.add(maybeProduct)
  }

  const normalizedReal = normalizeExplorerApps(realApps)
  for (const app of normalizedReal) {
    const officialSlug = getPublicOfficialSlug(app)
    if (!officialSlug)
      continue

    const canonicalProduct = resolveCanonicalProductSlug(officialSlug)
    if (canonicalProduct && removedProductSlugs.has(canonicalProduct))
      continue

    const canonicalSlug = canonicalProduct ?? officialSlug.toLowerCase()
    if (seenSlugs.has(canonicalSlug))
      continue
    seenSlugs.add(canonicalSlug)

    const catalogKind: 'product' | 'app' = canonicalProduct ? 'product' : 'app'
    const entry = resolveAppEntry(app)
    const landing = canonicalProduct ? getAppLandingConfig(canonicalProduct) : null
    const deliveryBadges = landing
      ? buildProductBadges(resolveCatalogMeta(app, canonicalProduct, publicConfig), landing)
      : (entry.primaryUrl ? ['Web'] : ['仅客户端'])

    items.push({
      ...app,
      canonicalSlug,
      canonicalPath: getOfficialEntryPath(canonicalSlug),
      catalogKind,
      hasWebEntry: Boolean(entry.primaryUrl),
      primaryUrl: entry.primaryUrl,
      isSso: isSsoCatalogApp(canonicalSlug) || isSsoCatalogApp(app.slug),
      isFallback: isFallbackAppRecord(app),
      deliveryBadges,
      searchText: buildSearchText(app, canonicalSlug, catalogKind, deliveryBadges, landing),
    })
  }

  for (const slug of CURATED_PRODUCT_SLUGS) {
    if (seenSlugs.has(slug) || removedProductSlugs.has(slug))
      continue
    const landing = getAppLandingConfig(slug)
    if (!landing)
      continue
    const normalized = normalizeExplorerApps([landing.fallbackRecord])[0]!
    const meta = resolveCatalogMeta(landing.fallbackRecord, slug, publicConfig)
    const deliveryBadges = buildProductBadges(meta, landing)

    seenSlugs.add(slug)
    items.push({
      ...normalized,
      tagline: normalized.tagline || landing.tagline,
      canonicalSlug: slug,
      canonicalPath: getOfficialEntryPath(slug),
      catalogKind: 'product',
      hasWebEntry: Boolean(meta.primaryUrl),
      primaryUrl: meta.primaryUrl,
      isSso: isSsoCatalogApp(slug),
      isFallback: true,
      deliveryBadges,
      searchText: buildSearchText(
        { ...normalized, tagline: normalized.tagline || landing.tagline },
        slug,
        'product',
        deliveryBadges,
        landing,
      ),
    })
  }

  return items
}

export function filterUnifiedExploreItems(
  items: UnifiedExploreItem[],
  query: string,
  scope: ExploreScope = 'all',
): UnifiedExploreItem[] {
  const normalizedQuery = query.trim().toLocaleLowerCase('zh-CN')
  return items.filter((item) => {
    if (scope === 'products' && item.catalogKind !== 'product')
      return false
    if (scope === 'apps' && item.catalogKind !== 'app')
      return false
    if (!normalizedQuery)
      return true
    return item.searchText.includes(normalizedQuery)
  })
}
