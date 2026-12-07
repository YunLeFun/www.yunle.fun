import type { AppLandingConfig } from '~/config/app-landings'
import type { AppClientDownloads, AppRecord } from '~/types/app'
import type { ExplorerApp, ExplorerCategoryId } from '~/types/app-explorer'
import { isOfficialOwner } from '~/config'
import { appExplorerMeta } from '~/config/app-explorer'
import { appIcons, resolveAppIconSrc } from '~/config/app-icons'
import { getAppLandingConfig } from '~/config/app-landings'
import { isSsoExplorerAppSlug, ssoExplorerApps } from '~/config/sso-explorer'
import { normalizeExplorerApps } from '~/utils/app-explorer'

const GITHUB_REPO_PATTERN = /^[\w.-]+\/[\w.-]+$/
const HEX_COLOR_PATTERN = /^#([\da-f]{3}|[\da-f]{6})$/i

export interface ResolvedAppClients {
  iosAppStoreUrl: string | null
  iosTestFlightUrl: string | null
  iosMinimumVersion: string | null
  androidApkUrl: string | null
  androidMinimumVersion: string | null
  githubReleasesUrl: string | null
  hasNativeClients: boolean
  hasAnyDownloadLink: boolean
}

/** Resolved presentation metadata for an app detail page. */
export interface AppDetailMeta {
  category: ExplorerCategoryId
  categoryLabel: string
  tags: string[]
  featured: boolean
  isOfficial: boolean
  isSso: boolean
  isPublicListing: boolean
  accent: string
  iconCandidates: string[]
  primaryUrl: string | null
  backupUrl: string | null
  githubUrl: string | null
  supportUrl: string | null
  privacyPolicyUrl: string | null
  docsUrl: string | null
  clients: ResolvedAppClients
  landing: AppLandingConfig | null
  visibilityLabel: string
  visibilityTone: 'success' | 'info' | 'neutral'
}

/**
 * Build concise Hero eyebrow segments (`分类 · 官方 · 精选`).
 * SSO is surfaced separately as an inline note beside the links list.
 *
 * @param meta - App detail metadata subset
 * @returns Ordered non-empty eyebrow labels
 */
export function buildAppHeroEyebrow(meta: Pick<AppDetailMeta, 'categoryLabel' | 'isOfficial' | 'featured'>): string[] {
  return [meta.categoryLabel, meta.isOfficial && '官方', meta.featured && '精选']
    .filter((item): item is string => Boolean(item))
}

/**
 * Validate whether a URL uses an explicit `http:` or `https:` protocol.
 *
 * @param url - Candidate URL string
 * @returns True if the string parses as an HTTP(S) URL
 */
export function isSafeHttpUrl(url?: string | null): url is string {
  const trimmed = url?.trim()
  if (!trimmed)
    return false
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  }
  catch {
    return false
  }
}

/**
 * Format an HTTP(S) URL into a clean host + pathname string for display.
 *
 * @param url - Validated HTTP(S) URL
 * @returns Clean host and pathname without protocol or trailing slash
 */
export function formatDisplayUrl(url: string): string {
  const trimmed = url.trim()
  try {
    const parsed = new URL(trimmed)
    const pathname = parsed.pathname.replace(/\/+$/, '')
    return `${parsed.host}${pathname}`
  }
  catch {
    return trimmed.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
  }
}

function parseHexRgb(hex: string): [number, number, number] | null {
  const match = HEX_COLOR_PATTERN.exec(hex.trim())
  if (!match)
    return null
  const digits = match[1]!
  if (digits.length === 3) {
    return [
      Number.parseInt(digits[0]! + digits[0]!, 16),
      Number.parseInt(digits[1]! + digits[1]!, 16),
      Number.parseInt(digits[2]! + digits[2]!, 16),
    ]
  }
  return [
    Number.parseInt(digits.slice(0, 2), 16),
    Number.parseInt(digits.slice(2, 4), 16),
    Number.parseInt(digits.slice(4, 6), 16),
  ]
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const linearize = (channel: number) => {
    const srgb = channel / 255
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b)
}

function hslSaturation([r, g, b]: [number, number, number]): number {
  const nr = r / 255
  const ng = g / 255
  const nb = b / 255
  const max = Math.max(nr, ng, nb)
  const min = Math.min(nr, ng, nb)
  const delta = max - min
  if (delta === 0)
    return 0
  const lightness = (max + min) / 2
  return delta / (1 - Math.abs(2 * lightness - 1))
}

/**
 * Guard against near-white, near-black, or low-saturation `themeColor` values
 * that would wash out accents or reduce contrast on card surfaces.
 *
 * @param themeColor - Raw themeColor from app metadata
 * @param fallbackAccent - Safe fallback CSS color token or hex
 * @returns The validated theme color or the fallback accent
 */
export function resolveSafeAppAccent(themeColor: string | undefined, fallbackAccent: string): string {
  if (!themeColor)
    return fallbackAccent
  const rgb = parseHexRgb(themeColor)
  if (!rgb)
    return fallbackAccent

  const luminance = relativeLuminance(rgb)
  const saturation = hslSaturation(rgb)
  if (luminance > 0.78 || luminance < 0.04 || saturation < 0.18)
    return fallbackAccent

  return themeColor.trim()
}

function normalizeGithubUrl(githubRepo?: string | null): string | null {
  const trimmed = githubRepo?.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '')
  if (!trimmed || !GITHUB_REPO_PATTERN.test(trimmed))
    return null
  return `https://github.com/${trimmed}`
}

function resolveVisibility(app: AppRecord): { label: string, tone: AppDetailMeta['visibilityTone'] } {
  if (app.audience === 'workshop')
    return { label: '坊客专属', tone: 'info' }
  if (app.audience === 'owner' || !app.isPublic)
    return { label: '私有', tone: 'neutral' }
  return { label: '公开上架', tone: 'success' }
}

function resolveSafeUrl(candidate?: string | null): string | null {
  return isSafeHttpUrl(candidate) ? candidate.trim() : null
}

/**
 * Enrich an `AppRecord` with explorer taxonomy, SSO status, safe accent color,
 * ordered icon fallback candidates, client downloads, landing data, and validated external URLs.
 *
 * @param app - Raw app record
 * @param options - Optional resolution overrides
 * @param options.clientOverrides - Runtime client download overrides
 * @returns Enriched detail metadata for UI rendering
 */
export function resolveAppDetailMeta(
  app: AppRecord,
  options: { clientOverrides?: AppClientDownloads } = {},
): AppDetailMeta {
  const explorerWithoutTheme = normalizeExplorerApps([{ ...app, themeColor: undefined }])[0]!
  const explorerMeta = appExplorerMeta[app.slug]
  const landing = getAppLandingConfig(app.marketShortName || app.slug)
  const ssoApp = ssoExplorerApps.find(item => item.appId === app.slug || item.detailSlug === app.slug)
  const fallbackAccent = landing?.accent || explorerMeta?.accent || explorerWithoutTheme.accent
  const accent = resolveSafeAppAccent(app.themeColor, fallbackAccent)

  const recordTags = Array.isArray(app.tags)
    ? app.tags.map(tag => tag.trim()).filter(Boolean)
    : []
  const tags = recordTags.length > 0 ? recordTags : explorerWithoutTheme.tags

  const rawCandidates = [
    resolveAppIconSrc(app, { preferLogo: true }),
    ssoApp?.logoUrl,
    appIcons[app.slug],
  ]
  const iconCandidates = Array.from(
    new Set(rawCandidates.filter((src): src is string => Boolean(src && src.trim()))),
  )

  const websiteUrl = resolveSafeUrl(app.websiteUrl)
  const backupUrl = resolveSafeUrl(app.backupUrl)
  const supportUrl = resolveSafeUrl(app.supportUrl)
  const privacyPolicyUrl = resolveSafeUrl(app.privacyPolicyUrl)
  const githubUrl = normalizeGithubUrl(app.githubRepo)
  const docsUrl = resolveSafeUrl(app.docsUrl) ?? resolveSafeUrl(landing?.docsUrl)

  const overrides = options.clientOverrides
  const iosAppStoreUrl
    = resolveSafeUrl(app.clients?.ios?.appStoreUrl)
      ?? resolveSafeUrl(overrides?.ios?.appStoreUrl)
      ?? resolveSafeUrl(landing?.clients?.ios?.appStoreUrl)
  const iosTestFlightUrl
    = resolveSafeUrl(app.clients?.ios?.testFlightUrl)
      ?? resolveSafeUrl(overrides?.ios?.testFlightUrl)
      ?? resolveSafeUrl(landing?.clients?.ios?.testFlightUrl)
  const iosMinimumVersion
    = app.clients?.ios?.minimumVersion?.trim()
      || overrides?.ios?.minimumVersion?.trim()
      || landing?.clients?.ios?.minimumVersion?.trim()
      || null

  const androidApkUrl
    = resolveSafeUrl(app.clients?.android?.apkUrl)
      ?? resolveSafeUrl(overrides?.android?.apkUrl)
      ?? resolveSafeUrl(landing?.clients?.android?.apkUrl)
  const androidMinimumVersion
    = app.clients?.android?.minimumVersion?.trim()
      || overrides?.android?.minimumVersion?.trim()
      || landing?.clients?.android?.minimumVersion?.trim()
      || null

  const explicitReleasesUrl
    = resolveSafeUrl(app.clients?.githubReleasesUrl)
      ?? resolveSafeUrl(overrides?.githubReleasesUrl)
      ?? resolveSafeUrl(landing?.clients?.githubReleasesUrl)
  const githubReleasesUrl = explicitReleasesUrl ?? (githubUrl ? `${githubUrl}/releases` : null)

  const hasNativeClients = Boolean(
    iosAppStoreUrl
    || iosTestFlightUrl
    || iosMinimumVersion
    || androidApkUrl
    || androidMinimumVersion,
  )
  const hasAnyDownloadLink = Boolean(
    iosAppStoreUrl
    || iosTestFlightUrl
    || androidApkUrl
    || githubReleasesUrl,
  )

  const visibility = resolveVisibility(app)
  const isPublicListing = Boolean(app.isPublic && (!app.audience || app.audience === 'public'))

  return {
    category: explorerWithoutTheme.category,
    categoryLabel: explorerWithoutTheme.categoryLabel,
    tags,
    featured: explorerWithoutTheme.featured,
    isOfficial: Boolean(app.isOfficial) || isOfficialOwner(app.ownerLogin),
    isSso: Boolean(ssoApp) || isSsoExplorerAppSlug(app.slug),
    isPublicListing,
    accent,
    iconCandidates,
    primaryUrl: websiteUrl ?? backupUrl,
    backupUrl: websiteUrl && backupUrl && backupUrl !== websiteUrl ? backupUrl : null,
    githubUrl,
    supportUrl,
    privacyPolicyUrl,
    docsUrl,
    clients: {
      iosAppStoreUrl,
      iosTestFlightUrl,
      iosMinimumVersion,
      androidApkUrl,
      androidMinimumVersion,
      githubReleasesUrl,
      hasNativeClients,
      hasAnyDownloadLink,
    },
    landing,
    visibilityLabel: visibility.label,
    visibilityTone: visibility.tone,
  }
}

/**
 * Pick related public apps for bottom discovery, prioritizing matching category
 * and featured apps while preserving original catalog order within tiers.
 *
 * @param current - Currently viewed app
 * @param catalog - Public app catalog
 * @param limit - Maximum number of related apps to return
 * @returns Normalized related explorer apps
 */
export function selectRelatedApps(current: AppRecord, catalog: AppRecord[], limit = 3): ExplorerApp[] {
  if (limit <= 0)
    return []

  const currentExplorer = normalizeExplorerApps([current])[0]!
  const normalized = normalizeExplorerApps(
    catalog.filter(item => item.isPublic && item._id !== current._id && item.slug !== current.slug),
  )

  return normalized
    .map((app, index) => ({
      app,
      index,
      sameCategory: app.category === currentExplorer.category ? 1 : 0,
      featured: app.featured ? 1 : 0,
    }))
    .sort((left, right) => {
      if (right.sameCategory !== left.sameCategory)
        return right.sameCategory - left.sameCategory
      if (right.featured !== left.featured)
        return right.featured - left.featured
      return left.index - right.index
    })
    .slice(0, limit)
    .map(entry => entry.app)
}

/**
 * Format an epoch timestamp in `zh-CN` (`YYYY年M月D日`), returning `—` if invalid.
 *
 * @param ts - Epoch milliseconds
 * @returns Formatted date string or `—`
 */
export function formatAppDate(ts?: number): string {
  if (typeof ts !== 'number' || !Number.isFinite(ts) || ts <= 0)
    return '—'
  const date = new Date(ts)
  if (Number.isNaN(date.getTime()))
    return '—'
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}
