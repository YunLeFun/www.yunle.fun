import type { ClientPlatformRelease, ClientReleaseAsset, ClientReleaseManifest, ReleasePlatform } from '#shared/utils/client-release-manifest'
import type { AppLandingConfig } from '~/config/app-landings'
import type { AppClientDownloads, AppRecord } from '~/types/app'
import type { ExplorerApp, ExplorerCategoryId } from '~/types/app-explorer'
import type { SaierWindowsRelease } from '~/utils/saier-release'
import { getAppChangelogSource } from '#shared/utils/app-changelog'
import { isValidReleasePrefix } from '#shared/utils/client-release-manifest'
import { isOfficialOwner } from '~/config'
import { appExplorerMeta } from '~/config/app-explorer'
import { appIcons, resolveAppIconSrc } from '~/config/app-icons'
import { getAppLandingConfig } from '~/config/app-landings'
import { isSsoExplorerAppSlug, ssoExplorerApps } from '~/config/sso-explorer'
import { normalizeExplorerApps } from '~/utils/app-explorer'
import { getAppChangelogPath } from '~/utils/appRoutes'
import { saierMacosFallback, saierWindowsFallback } from '~/utils/saier-release'

const GITHUB_REPO_PATTERN = /^[\w.-]+\/[\w.-]+$/
const HEX_COLOR_PATTERN = /^#([\da-f]{3}|[\da-f]{6})$/i

export type ClientDownloadAsset = Pick<ClientReleaseAsset, 'id' | 'kind' | 'arch' | 'label' | 'url' | 'sha256' | 'size'>

export interface ResolvedAppClients {
  releasePrefix: string | null
  webDescription: string | null
  webBadgeLabel: string | null
  webActionLabel: string | null
  iosAppStoreUrl: string | null
  iosTestFlightUrl: string | null
  iosMinimumVersion: string | null
  iosStatusLabel: string | null
  iosDescription: string | null
  androidApkUrl: string | null
  androidVersion: string | null
  androidAssets: ClientDownloadAsset[]
  androidMinimumVersion: string | null
  androidStatusLabel: string | null
  androidDescription: string | null
  macosAppStoreUrl: string | null
  macosDmgUrl: string | null
  macosVersion: string | null
  macosAssets: ClientDownloadAsset[]
  macosMinimumVersion: string | null
  macosStatusLabel: string | null
  macosDescription: string | null
  macosActionLabel: string | null
  windowsStoreUrl: string | null
  windowsInstallerUrl: string | null
  windowsArm64Url: string | null
  windowsPortableUrl: string | null
  windowsVersion: string | null
  windowsAssets: ClientDownloadAsset[]
  windowsMinimumVersion: string | null
  windowsStatusLabel: string | null
  windowsDescription: string | null
  windowsActionLabel: string | null
  linuxPackageUrl: string | null
  linuxVersion: string | null
  linuxAssets: ClientDownloadAsset[]
  linuxMinimumVersion: string | null
  linuxStatusLabel: string | null
  linuxDescription: string | null
  linuxActionLabel: string | null
  githubReleasesUrl: string | null
  releasesDescription: string | null
  hasIosClient: boolean
  hasAndroidClient: boolean
  hasMacosClient: boolean
  hasWindowsClient: boolean
  hasLinuxClient: boolean
  hasWebClient: boolean
  hasNativeClients: boolean
  hasAnyDownloadLink: boolean
}

export interface AppReleaseSummary {
  platform: ReleasePlatform | null
  version: string
  publishedAt: string
  dateLabel: string
}

const releaseDateFormat = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

// 同一次发版的各平台可能相差几秒。按展示精度合并，独立发版则按时间排列。
function resolveReleases(manifest: ClientReleaseManifest | null, studio?: SaierWindowsRelease | null): AppReleaseSummary[] {
  const releases: AppReleaseSummary[] = []
  function add(platform: ReleasePlatform | null, version: string, publishedAt: string) {
    const timestamp = Date.parse(publishedAt)
    if (!Number.isFinite(timestamp))
      return
    releases.push({ platform, version, publishedAt, dateLabel: releaseDateFormat.format(timestamp).replaceAll('/', '-') })
  }

  if (manifest) {
    for (const platform of Object.keys(manifest.platforms) as ReleasePlatform[]) {
      const release = manifest.platforms[platform]
      if (release)
        add(platform, release.version, release.publishedAt)
    }
  }
  else if (studio?.version && studio.publishedAt) {
    add(null, studio.version, studio.publishedAt)
  }

  releases.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
  const latest = releases[0]
  if (latest && releases.length > 1 && releases.every(r => r.version === latest.version && r.dateLabel === latest.dateLabel))
    return [{ ...latest, platform: null }]
  return releases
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
  infoWebsiteUrl: string | null
  backupUrl: string | null
  githubUrl: string | null
  supportUrl: string | null
  privacyPolicyUrl: string | null
  docsUrl: string | null
  changelogPath: string | null
  releases: AppReleaseSummary[]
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

const STORE_APP_STORE_HOSTS = ['apps.apple.com'] as const
const WINDOWS_STORE_HOSTS = ['apps.microsoft.com'] as const
const STORE_TESTFLIGHT_HOSTS = ['testflight.apple.com'] as const
const GITHUB_RELEASES_HOSTS = ['github.com'] as const
const FIRST_PARTY_DOWNLOAD_HOSTS = [
  'github.com',
  'yunle.fun',
  'yunyoujun.cn',
  'yunlefun-cos-1253292018.cos.ap-shanghai.myqcloud.com',
] as const
const APPROVED_GITHUB_ORGS = new Set(['yunyoujun', 'yunlefun'])

function matchesAllowedHost(hostname: string, allowedHosts: readonly string[]): boolean {
  const lower = hostname.toLowerCase()
  return allowedHosts.some(allowed => lower === allowed || lower.endsWith(`.${allowed}`))
}

function isApprovedGithubRepoPath(pathname: string): boolean {
  const firstSegment = pathname.replace(/^\/+/, '').split('/')[0]?.toLowerCase() || ''
  return APPROVED_GITHUB_ORGS.has(firstSegment)
}

/**
 * Validate whether a URL uses an explicit `http:` or `https:` protocol without embedded credentials.
 *
 * @param url - Candidate URL string
 * @returns True if the string parses as an HTTP(S) URL without credentials
 */
export function isSafeHttpUrl(url?: unknown): url is string {
  if (typeof url !== 'string')
    return false
  const trimmed = url.trim()
  if (!trimmed)
    return false
  try {
    const parsed = new URL(trimmed)
    if (parsed.username || parsed.password)
      return false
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

function resolveSafeUrl(candidate?: unknown): string | null {
  if (!isSafeHttpUrl(candidate))
    return null
  return new URL(candidate.trim()).toString()
}

function resolveVerifiedDownloadUrl(candidate: unknown, allowedHosts: readonly string[]): string | null {
  if (typeof candidate !== 'string')
    return null
  const trimmed = candidate.trim()
  if (!trimmed)
    return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password)
      return null
    if (!matchesAllowedHost(parsed.hostname, allowedHosts))
      return null
    if (parsed.hostname.toLowerCase() === 'github.com' && !isApprovedGithubRepoPath(parsed.pathname))
      return null
    return parsed.toString()
  }
  catch {
    return null
  }
}

/** 目录和详情共用网页入口。仅供介绍的官网不能当作可直接打开的客户端。 */
export function resolveAppEntry(app: AppRecord, overrides?: AppClientDownloads) {
  const isOfficial = Boolean(app.isOfficial) || isOfficialOwner(app.ownerLogin)
  const landing = isOfficial ? getAppLandingConfig(app.marketShortName || app.slug) : null
  // 仅持久化的官方标识能启用发布清单。启用后不再回退到旧的静态下载地址。
  const candidatePrefix = app.isOfficial === true && isValidReleasePrefix(app.clients?.releasePrefix)
    ? app.clients!.releasePrefix!
    : null
  const fallbackLandingClients = candidatePrefix ? undefined : landing?.clients
  const webDisabled = app.clients?.web === false || overrides?.web === false || fallbackLandingClients?.web === false
  const websiteUrl = resolveSafeUrl(app.websiteUrl)
  const backupUrl = resolveSafeUrl(app.backupUrl)
  const url = websiteUrl ?? backupUrl

  return {
    isOfficial,
    landing,
    candidatePrefix,
    fallbackLandingClients,
    primaryUrl: webDisabled ? null : url,
    infoWebsiteUrl: webDisabled ? url : null,
    backupUrl: websiteUrl && backupUrl && backupUrl !== websiteUrl ? backupUrl : null,
  }
}

/**
 * Enrich an `AppRecord` with explorer taxonomy, SSO status, safe accent color,
 * ordered icon fallback candidates, client downloads, landing data, and validated external URLs.
 *
 * @param app - Raw app record
 * @param options - Optional resolution overrides
 * @param options.clientOverrides - Runtime client download overrides
 * @param options.releaseManifest - Verified multi-platform R2 release manifest
 * @param options.studioRelease - Verified Saier Studio release for legacy desktop downloads
 * @returns Enriched detail metadata for UI rendering
 */
export function resolveAppDetailMeta(
  app: AppRecord,
  options: { clientOverrides?: AppClientDownloads, releaseManifest?: ClientReleaseManifest | null, studioRelease?: SaierWindowsRelease | null } = {},
): AppDetailMeta {
  const explorerWithoutTheme = normalizeExplorerApps([{ ...app, themeColor: undefined }])[0]!
  const overrides = options.clientOverrides
  const { isOfficial, landing, candidatePrefix, fallbackLandingClients, primaryUrl, infoWebsiteUrl, backupUrl } = resolveAppEntry(app, overrides)
  const explorerMeta = isOfficial ? appExplorerMeta[app.slug] : undefined
  const ssoApp = isOfficial
    ? ssoExplorerApps.find(item => item.appId === app.slug || item.detailSlug === app.slug)
    : undefined
  const fallbackAccent = landing?.accent || explorerMeta?.accent || explorerWithoutTheme.accent
  const accent = resolveSafeAppAccent(app.themeColor, fallbackAccent)

  const recordTags = Array.isArray(app.tags)
    ? app.tags.map(tag => tag.trim()).filter(Boolean)
    : []
  const tags = recordTags.length > 0 ? recordTags : (isOfficial ? explorerWithoutTheme.tags : [])

  const rawCandidates = [
    resolveAppIconSrc(app, { preferLogo: true }),
    ssoApp?.logoUrl,
    isOfficial ? appIcons[app.slug] : undefined,
  ]
  const iconCandidates = Array.from(
    new Set(rawCandidates.filter((src): src is string => Boolean(src && src.trim()))),
  )

  const supportUrl = resolveSafeUrl(app.supportUrl)
  const privacyPolicyUrl
    = resolveSafeUrl(app.privacyPolicyUrl)
      ?? (isOfficial ? resolveSafeUrl(landing?.fallbackRecord.privacyPolicyUrl) : null)
  const githubUrl = normalizeGithubUrl(app.githubRepo)
  const docsUrl = resolveSafeUrl(app.docsUrl) ?? resolveSafeUrl(landing?.docsUrl)

  const trustedManifest = candidatePrefix && options.releaseManifest?.product === candidatePrefix
    ? options.releaseManifest
    : null
  const toAssets = (rel?: ClientPlatformRelease): ClientDownloadAsset[] =>
    rel?.assets?.map(({ id, kind, arch, label, url, sha256, size }) => ({ id, kind, arch, label, url, sha256, size })) ?? []

  const webConfigApp = typeof app.clients?.web === 'object' && app.clients.web !== null ? app.clients.web : undefined
  const webConfigOverrides = typeof overrides?.web === 'object' && overrides.web !== null ? overrides.web : undefined
  const webConfigLanding = typeof fallbackLandingClients?.web === 'object' && fallbackLandingClients.web !== null ? fallbackLandingClients.web : undefined

  const webDescription
    = webConfigApp?.description?.trim()
      || webConfigOverrides?.description?.trim()
      || webConfigLanding?.description?.trim()
      || null
  const webBadgeLabel
    = webConfigApp?.badgeLabel?.trim()
      || webConfigOverrides?.badgeLabel?.trim()
      || webConfigLanding?.badgeLabel?.trim()
      || null
  const webActionLabel
    = webConfigApp?.actionLabel?.trim()
      || webConfigOverrides?.actionLabel?.trim()
      || webConfigLanding?.actionLabel?.trim()
      || null

  const iosAppStoreUrl
    = resolveVerifiedDownloadUrl(app.clients?.ios?.appStoreUrl, STORE_APP_STORE_HOSTS)
      ?? resolveVerifiedDownloadUrl(overrides?.ios?.appStoreUrl, STORE_APP_STORE_HOSTS)
      ?? resolveVerifiedDownloadUrl(fallbackLandingClients?.ios?.appStoreUrl, STORE_APP_STORE_HOSTS)
  const iosTestFlightUrl
    = resolveVerifiedDownloadUrl(app.clients?.ios?.testFlightUrl, STORE_TESTFLIGHT_HOSTS)
      ?? resolveVerifiedDownloadUrl(overrides?.ios?.testFlightUrl, STORE_TESTFLIGHT_HOSTS)
      ?? resolveVerifiedDownloadUrl(fallbackLandingClients?.ios?.testFlightUrl, STORE_TESTFLIGHT_HOSTS)
  const iosMinimumVersion
    = app.clients?.ios?.minimumVersion?.trim()
      || overrides?.ios?.minimumVersion?.trim()
      || fallbackLandingClients?.ios?.minimumVersion?.trim()
      || null
  const iosStatusLabel
    = app.clients?.ios?.statusLabel?.trim()
      || overrides?.ios?.statusLabel?.trim()
      || fallbackLandingClients?.ios?.statusLabel?.trim()
      || null
  const iosDescription
    = app.clients?.ios?.description?.trim()
      || overrides?.ios?.description?.trim()
      || fallbackLandingClients?.ios?.description?.trim()
      || null

  const androidRelease = trustedManifest?.platforms.android
  const androidAssets = toAssets(androidRelease)
  const androidVersion = androidRelease?.version ?? null
  const androidApkUrl
    = resolveVerifiedDownloadUrl(app.clients?.android?.apkUrl, FIRST_PARTY_DOWNLOAD_HOSTS)
      ?? resolveVerifiedDownloadUrl(overrides?.android?.apkUrl, FIRST_PARTY_DOWNLOAD_HOSTS)
      ?? resolveVerifiedDownloadUrl(fallbackLandingClients?.android?.apkUrl, FIRST_PARTY_DOWNLOAD_HOSTS)
  const androidMinimumVersion
    = app.clients?.android?.minimumVersion?.trim()
      || androidRelease?.minimumVersion?.trim()
      || overrides?.android?.minimumVersion?.trim()
      || fallbackLandingClients?.android?.minimumVersion?.trim()
      || null
  const androidStatusLabel
    = app.clients?.android?.statusLabel?.trim()
      || overrides?.android?.statusLabel?.trim()
      || fallbackLandingClients?.android?.statusLabel?.trim()
      || null
  const androidDescription
    = app.clients?.android?.description?.trim()
      || overrides?.android?.description?.trim()
      || fallbackLandingClients?.android?.description?.trim()
      || null

  const macosRelease = trustedManifest?.platforms.macos
  const macosAssets = toAssets(macosRelease)
  const macosVersion = macosRelease?.version ?? null
  const macosAppStoreUrl
    = resolveVerifiedDownloadUrl(app.clients?.macos?.appStoreUrl, STORE_APP_STORE_HOSTS)
      ?? resolveVerifiedDownloadUrl(overrides?.macos?.appStoreUrl, STORE_APP_STORE_HOSTS)
      ?? resolveVerifiedDownloadUrl(fallbackLandingClients?.macos?.appStoreUrl, STORE_APP_STORE_HOSTS)
  const macosDmgUrl
    = resolveVerifiedDownloadUrl(app.clients?.macos?.dmgUrl, FIRST_PARTY_DOWNLOAD_HOSTS)
      ?? resolveVerifiedDownloadUrl(overrides?.macos?.dmgUrl, FIRST_PARTY_DOWNLOAD_HOSTS)
      ?? resolveVerifiedDownloadUrl(fallbackLandingClients?.macos?.dmgUrl, FIRST_PARTY_DOWNLOAD_HOSTS)
  const macosMinimumVersion
    = app.clients?.macos?.minimumVersion?.trim()
      || macosRelease?.minimumVersion?.trim()
      || overrides?.macos?.minimumVersion?.trim()
      || fallbackLandingClients?.macos?.minimumVersion?.trim()
      || null
  const macosStatusLabel
    = app.clients?.macos?.statusLabel?.trim()
      || overrides?.macos?.statusLabel?.trim()
      || fallbackLandingClients?.macos?.statusLabel?.trim()
      || null
  const macosDescription
    = app.clients?.macos?.description?.trim()
      || overrides?.macos?.description?.trim()
      || fallbackLandingClients?.macos?.description?.trim()
      || null
  const macosActionLabel
    = app.clients?.macos?.actionLabel?.trim()
      || overrides?.macos?.actionLabel?.trim()
      || fallbackLandingClients?.macos?.actionLabel?.trim()
      || null

  const windowsRelease = trustedManifest?.platforms.windows
  const windowsAssets = toAssets(windowsRelease)
  const windowsVersion = windowsRelease?.version ?? null
  const windowsStoreUrl
    = resolveVerifiedDownloadUrl(app.clients?.windows?.storeUrl, WINDOWS_STORE_HOSTS)
      ?? resolveVerifiedDownloadUrl(overrides?.windows?.storeUrl, WINDOWS_STORE_HOSTS)
      ?? resolveVerifiedDownloadUrl(fallbackLandingClients?.windows?.storeUrl, WINDOWS_STORE_HOSTS)
  const windowsInstallerUrl
    = resolveVerifiedDownloadUrl(app.clients?.windows?.installerUrl, FIRST_PARTY_DOWNLOAD_HOSTS)
      ?? resolveVerifiedDownloadUrl(overrides?.windows?.installerUrl, FIRST_PARTY_DOWNLOAD_HOSTS)
      ?? resolveVerifiedDownloadUrl(fallbackLandingClients?.windows?.installerUrl, FIRST_PARTY_DOWNLOAD_HOSTS)
  const windowsArm64Url
    = resolveVerifiedDownloadUrl(app.clients?.windows?.arm64Url, FIRST_PARTY_DOWNLOAD_HOSTS)
      ?? resolveVerifiedDownloadUrl(overrides?.windows?.arm64Url, FIRST_PARTY_DOWNLOAD_HOSTS)
      ?? resolveVerifiedDownloadUrl(fallbackLandingClients?.windows?.arm64Url, FIRST_PARTY_DOWNLOAD_HOSTS)
  const windowsMinimumVersion
    = app.clients?.windows?.minimumVersion?.trim()
      || windowsRelease?.minimumVersion?.trim()
      || overrides?.windows?.minimumVersion?.trim()
      || fallbackLandingClients?.windows?.minimumVersion?.trim()
      || null
  const windowsStatusLabel
    = app.clients?.windows?.statusLabel?.trim()
      || overrides?.windows?.statusLabel?.trim()
      || fallbackLandingClients?.windows?.statusLabel?.trim()
      || null
  const windowsDescription
    = app.clients?.windows?.description?.trim()
      || overrides?.windows?.description?.trim()
      || fallbackLandingClients?.windows?.description?.trim()
      || null
  const windowsActionLabel
    = app.clients?.windows?.actionLabel?.trim()
      || overrides?.windows?.actionLabel?.trim()
      || fallbackLandingClients?.windows?.actionLabel?.trim()
      || null

  const linuxRelease = trustedManifest?.platforms.linux
  const linuxAssets = toAssets(linuxRelease)
  const linuxVersion = linuxRelease?.version ?? null
  const linuxPackageUrl
    = resolveVerifiedDownloadUrl(app.clients?.linux?.packageUrl, FIRST_PARTY_DOWNLOAD_HOSTS)
      ?? resolveVerifiedDownloadUrl(overrides?.linux?.packageUrl, FIRST_PARTY_DOWNLOAD_HOSTS)
      ?? resolveVerifiedDownloadUrl(fallbackLandingClients?.linux?.packageUrl, FIRST_PARTY_DOWNLOAD_HOSTS)
  const linuxMinimumVersion
    = app.clients?.linux?.minimumVersion?.trim()
      || linuxRelease?.minimumVersion?.trim()
      || overrides?.linux?.minimumVersion?.trim()
      || fallbackLandingClients?.linux?.minimumVersion?.trim()
      || null
  const linuxStatusLabel
    = app.clients?.linux?.statusLabel?.trim()
      || overrides?.linux?.statusLabel?.trim()
      || fallbackLandingClients?.linux?.statusLabel?.trim()
      || null
  const linuxDescription
    = app.clients?.linux?.description?.trim()
      || overrides?.linux?.description?.trim()
      || fallbackLandingClients?.linux?.description?.trim()
      || null
  const linuxActionLabel
    = app.clients?.linux?.actionLabel?.trim()
      || overrides?.linux?.actionLabel?.trim()
      || fallbackLandingClients?.linux?.actionLabel?.trim()
      || null

  const explicitReleasesUrl
    = resolveVerifiedDownloadUrl(app.clients?.githubReleasesUrl, GITHUB_RELEASES_HOSTS)
      ?? resolveVerifiedDownloadUrl(overrides?.githubReleasesUrl, GITHUB_RELEASES_HOSTS)
      ?? resolveVerifiedDownloadUrl(fallbackLandingClients?.githubReleasesUrl, GITHUB_RELEASES_HOSTS)
  const githubReleasesUrl = explicitReleasesUrl ?? (githubUrl ? `${githubUrl}/releases` : null)
  const releasesDescription
    = app.clients?.releasesDescription?.trim()
      || overrides?.releasesDescription?.trim()
      || fallbackLandingClients?.releasesDescription?.trim()
      || null

  // A description, preview label or repository alone does not provide a download.
  const hasIosClient = Boolean(iosAppStoreUrl || iosTestFlightUrl)
  const hasAndroidClient = Boolean(androidAssets.length > 0 || androidApkUrl)
  const hasMacosClient = Boolean(macosAppStoreUrl || macosAssets.length > 0 || macosDmgUrl)
  const hasWindowsClient = Boolean(windowsStoreUrl || windowsAssets.length > 0 || windowsInstallerUrl || windowsArm64Url)
  const hasLinuxClient = Boolean(linuxAssets.length > 0 || linuxPackageUrl)
  const hasWebClient = Boolean(primaryUrl)
  const hasNativeClients = Boolean(
    hasIosClient
    || hasAndroidClient
    || hasMacosClient
    || hasWindowsClient
    || hasLinuxClient,
  )
  const hasAnyDownloadLink = Boolean(hasNativeClients || githubReleasesUrl)

  const changelog = getAppChangelogSource(landing?.slug)
  const studio = !candidatePrefix && landing?.slug === 'saier' && app.isOfficial === true
    ? options.studioRelease ?? saierWindowsFallback
    : null
  const studioWindows = windowsInstallerUrl === saierWindowsFallback.installer ? studio : null
  const studioMac = macosDmgUrl === saierMacosFallback && studio?.macosDmg ? studio : null

  const visibility = resolveVisibility(app)
  const isPublicListing = Boolean(app.isPublic && (!app.audience || app.audience === 'public'))

  return {
    category: isOfficial ? explorerWithoutTheme.category : 'other',
    categoryLabel: isOfficial ? explorerWithoutTheme.categoryLabel : '其他云朵',
    tags,
    featured: isOfficial ? explorerWithoutTheme.featured : false,
    isOfficial,
    isSso: isOfficial && (Boolean(ssoApp) || isSsoExplorerAppSlug(app.slug)),
    isPublicListing,
    accent,
    iconCandidates,
    primaryUrl,
    infoWebsiteUrl,
    backupUrl,
    githubUrl,
    supportUrl,
    privacyPolicyUrl,
    docsUrl,
    changelogPath: changelog ? getAppChangelogPath(changelog.slug) : null,
    releases: resolveReleases(trustedManifest, studioWindows ?? studioMac),
    clients: {
      releasePrefix: candidatePrefix,
      webDescription,
      webBadgeLabel,
      webActionLabel,
      iosAppStoreUrl,
      iosTestFlightUrl,
      iosMinimumVersion,
      iosStatusLabel,
      iosDescription,
      androidApkUrl,
      androidVersion,
      androidAssets,
      androidMinimumVersion,
      androidStatusLabel,
      androidDescription,
      macosAppStoreUrl,
      macosDmgUrl: studioMac?.macosDmg ?? macosDmgUrl,
      macosVersion: studioMac?.version ?? macosVersion,
      macosAssets,
      macosMinimumVersion,
      macosStatusLabel,
      macosDescription,
      macosActionLabel,
      windowsStoreUrl,
      windowsInstallerUrl: studioWindows?.installer ?? windowsInstallerUrl,
      windowsPortableUrl: studioWindows?.portable ?? null,
      windowsArm64Url,
      windowsVersion: studioWindows?.version ?? windowsVersion,
      windowsAssets,
      windowsMinimumVersion,
      windowsStatusLabel,
      windowsDescription,
      windowsActionLabel,
      linuxPackageUrl,
      linuxVersion,
      linuxAssets,
      linuxMinimumVersion,
      linuxStatusLabel,
      linuxDescription,
      linuxActionLabel,
      githubReleasesUrl,
      releasesDescription,
      hasIosClient,
      hasAndroidClient,
      hasMacosClient,
      hasWindowsClient,
      hasLinuxClient,
      hasWebClient,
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
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}
