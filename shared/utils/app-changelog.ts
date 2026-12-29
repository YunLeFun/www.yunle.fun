export type AppChangelogEntryPlatform = 'ios' | 'macos' | 'android' | 'windows' | 'web' | 'general'
export type AppChangelogPlatform = 'all' | AppChangelogEntryPlatform

export interface AppChangelogSource {
  slug: string
  appName: string
  githubRepo: string
  releaseTagPrefix?: string
  /** A shared repository can contain years of unrelated releases before the first desktop builds. */
  firstReleaseTags?: readonly string[]
  githubReleasesUrl: string
  changelogFileUrl?: string
}

export const CHANGELOG_CATEGORIES = {
  feature: '新功能',
  improvement: '体验优化',
  fix: '问题修复',
} as const

export type ChangelogCategory = keyof typeof CHANGELOG_CATEGORIES

export interface AppChangelogEntry {
  id: string
  tag: string | null
  title: string
  date: string | null
  url: string
  platforms: AppChangelogEntryPlatform[]
  bullets: string[]
  /** Indexes into bullets keep the wire format compact and flat clients compatible. */
  groups?: { category: ChangelogCategory, start: number }[]
  upcoming?: boolean
  installationOnly?: boolean
  source: 'releases-atom' | 'releases' | 'changelog-md'
}

export interface AppChangelogResponse {
  slug: string
  appName: string
  githubRepo: string
  githubReleasesUrl: string
  changelogFileUrl?: string
  fetchedAt: string | null
  stale: boolean
  pending?: boolean
  nextPage?: number
  entries: AppChangelogEntry[]
  degraded: boolean
}

export const APP_CHANGELOG_PLATFORM_LABELS: Record<AppChangelogPlatform, string> = {
  all: '全部',
  ios: 'iOS',
  macos: 'macOS',
  android: 'Android',
  windows: 'Windows',
  web: 'Web',
  general: '通用',
}

export const APP_CHANGELOG_SOURCES: Record<string, AppChangelogSource> = {
  todo: {
    slug: 'todo',
    appName: '云待办',
    githubRepo: 'YunLeFun/todo',
    githubReleasesUrl: 'https://github.com/YunLeFun/todo/releases',
    changelogFileUrl: 'https://github.com/YunLeFun/todo/blob/main/CHANGELOG.md',
  },
  saier: {
    slug: 'saier',
    appName: '云绘',
    releaseTagPrefix: 'studio-',
    firstReleaseTags: ['studio-v0.1.0'],
    githubRepo: 'YunYouJun/saier',
    githubReleasesUrl: 'https://github.com/YunYouJun/saier/releases',
  },
  yunmerch: {
    slug: 'yunmerch',
    appName: '云造',
    releaseTagPrefix: 'merch-',
    firstReleaseTags: ['merch-macos-v0.1.1', 'merch-windows-v0.1.1'],
    githubRepo: 'YunYouJun/saier',
    githubReleasesUrl: 'https://github.com/YunYouJun/saier/releases',
  },
  cook: {
    slug: 'cook',
    appName: '云食册',
    githubRepo: 'YunYouJun/cook',
    githubReleasesUrl: 'https://github.com/YunYouJun/cook/releases',
  },
  yunbox: {
    slug: 'yunbox',
    appName: '云匣',
    githubRepo: 'YunLeFun/yunbox',
    githubReleasesUrl: 'https://github.com/YunLeFun/yunbox/releases',
    changelogFileUrl: 'https://github.com/YunLeFun/yunbox/blob/main/docs/changelog.md',
  },
}

const ASSET_BOILERPLATE_RE = /SHA256SUMS|Authenticode|统一下载入口|在账号面板打开「同步服务」/i
const CONVENTIONAL_COMMIT_STUB_RE = /^(?:feat|fix|chore|ci|docs|test|build|refactor|perf|style)(?:\([^)]*\))?!?:\s*\S/i

export function getAppChangelogSource(slug?: string | null): AppChangelogSource | null {
  const normalized = slug?.trim().toLowerCase()
  if (!normalized || !Object.hasOwn(APP_CHANGELOG_SOURCES, normalized))
    return null
  return APP_CHANGELOG_SOURCES[normalized] ?? null
}

export function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, '\'')
    .replace(/&#x([\da-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16)
      return Number.isFinite(code) && code > 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : ''
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : ''
    })
    .replace(/&amp;/g, '&')
}

export function stripHtmlTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

export function inferPlatformsFromRelease(
  tag: string | null,
  title: string,
  githubRepo: string,
): AppChangelogEntryPlatform[] {
  const found = new Set<AppChangelogEntryPlatform>()
  const normalizedTag = (tag ?? '').trim().toLowerCase()
  const combined = `${normalizedTag} ${title}`.toLowerCase()

  if (normalizedTag.startsWith('ios-') || /\bios\b|\bipados\b/.test(combined))
    found.add('ios')
  if (normalizedTag.startsWith('macos-') || /\bmacos\b/.test(combined))
    found.add('macos')
  if (normalizedTag.startsWith('windows-') || /\bwindows\b/.test(combined))
    found.add('windows')
  if (normalizedTag.startsWith('web-') || /\bweb\b/.test(combined))
    found.add('web')
  if (/\bapple\b/.test(combined)) {
    found.add('ios')
    found.add('macos')
  }
  if (/\bandroid\b|\bapk\b/.test(combined) || (githubRepo === 'YunLeFun/todo' && /^v\d+\.\d+\.\d+$/.test(normalizedTag)))
    found.add('android')

  return found.size > 0 ? Array.from(found) : ['general']
}

function dedupeBullets(items: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of items) {
    const cleaned = raw.replace(/\s+/g, ' ').trim()
    if (!cleaned || seen.has(cleaned))
      continue
    seen.add(cleaned)
    result.push(cleaned)
  }
  return result
}

function extractListItems(listHtml: string): string[] {
  const items: string[] = []
  const liRe = /<li\b[^>]*>([\s\S]*?)<\/li>/gi
  let match: RegExpExecArray | null = liRe.exec(listHtml)
  while (match !== null) {
    const text = stripHtmlTags(match[1] ?? '')
    if (text)
      items.push(text)
    match = liRe.exec(listHtml)
  }
  return items
}

export function extractBulletsFromReleaseHtml(rawHtml: string): string[] {
  const decoded = decodeHtmlEntities(rawHtml)

  const changelogHeadingRe = /<h[23]\b[^>]*>\s*更新内容\s*<\/h[23]>([\s\S]*?)<(?:ul|ol)\b[^>]*>([\s\S]*?)<\/(?:ul|ol)>/i
  const headingMatch = changelogHeadingRe.exec(decoded)
  if (headingMatch && !headingMatch[1]?.includes('<h')) {
    const sectionItems = dedupeBullets(extractListItems(headingMatch[2] ?? ''))
    if (sectionItems.length > 0)
      return sectionItems
  }

  const allItems = extractListItems(decoded)
  if (allItems.length > 0) {
    const nonBoilerplate = allItems.filter(item => !ASSET_BOILERPLATE_RE.test(item))
    return dedupeBullets(nonBoilerplate)
  }

  const paragraphs: string[] = []
  const pRe = /<p\b[^>]*>([\s\S]*?)<\/p>/gi
  let pMatch: RegExpExecArray | null = pRe.exec(decoded)
  while (pMatch !== null) {
    const text = stripHtmlTags(pMatch[1] ?? '')
    if (text)
      paragraphs.push(text)
    pMatch = pRe.exec(decoded)
  }
  if (paragraphs.length > 0)
    return dedupeBullets(paragraphs.filter(item => !/^SHA256SUMS(?:[.-]\S*)?$/i.test(item)))

  const plain = stripHtmlTags(decoded)
  return plain && !ASSET_BOILERPLATE_RE.test(plain) ? [plain] : []
}

function groupedChanges(html: string): Pick<AppChangelogEntry, 'bullets' | 'groups'> | undefined {
  const section = /<h[23]\b[^>]*>\s*更新内容\s*<\/h[23]>([\s\S]*?)(?=<h[123]\b|$)/i.exec(html)?.[1]
  if (!section)
    return

  const bullets: string[] = []
  const groups: NonNullable<AppChangelogEntry['groups']> = []
  const seen = new Set<string>()
  for (const [, heading, body] of section.matchAll(/<h4\b[^>]*>([\s\S]*?)<\/h4>([\s\S]*?)(?=<h4\b|$)/gi)) {
    const name = stripHtmlTags(heading ?? '').replace(/^\P{L}+/u, '')
    const category = (Object.keys(CHANGELOG_CATEGORIES) as ChangelogCategory[])
      .find(key => CHANGELOG_CATEGORIES[key] === name)
    if (!category)
      return // An unknown heading must not hide the rest of an editorial release.
    const items = dedupeBullets(extractListItems(body ?? '')).filter(text => !seen.has(text))
    if (!items.length)
      continue
    groups.push({ category, start: bullets.length })
    for (const text of items) {
      seen.add(text)
      bullets.push(text)
    }
  }
  if (groups.length)
    return { bullets, groups }
}

// Native desktop releases may contain only artifact and first-launch instructions.
// Preserve useful installation details without presenting them as product changes.
function releaseDetails(html: string, tag: string | null, title: string, githubRepo: string) {
  const decoded = decodeHtmlEntities(html)
  const hasDownloads = /<h[23]\b[^>]*>[^<]*\bDownloads\s*<\/h[23]>/i.test(decoded)
  const changes = hasDownloads
    ? decoded.replace(/<h[23]\b[^>]*>[^<]*(?:\bDownloads|First-Launch Notes)\s*<\/h[23]>[\s\S]*?(?=<h[23]\b|$)/gi, '')
    : html
  const packages = hasDownloads ? extractListItems(decoded) : []
  // Only the leading OS label is a platform. “Apple Silicon” is a macOS CPU family.
  const platformHints = packages.map(line => /^(macOS|Windows|Android|iOS)\b[^:()]*\(/i.exec(line)?.[1]).filter(Boolean)
  const platforms = inferPlatformsFromRelease(tag, [title, ...platformHints].join(' '), githubRepo)
  const grouped = groupedChanges(decoded)
  if (grouped)
    return { platforms, ...grouped }
  const bullets = extractBulletsFromReleaseHtml(changes)
  const only = bullets.length === 1 ? bullets[0] : null
  const version = only?.match(/^(?:(?:YunMerch|Saier Studio)\s+)?(v?\d+\.\d+\.\d+(?:-\S+)?)$/i)?.[1]
  const redundant = only && (only === title || only === tag || (version && tag?.endsWith(version)))
  if (hasDownloads && (!bullets.length || redundant)) {
    const instructions = packages.filter(line => !/^(?:Official Homepage|Web Online Trial|Release Manifest)\s*:/i.test(line))
    return { platforms, bullets: dedupeBullets(instructions), installationOnly: true }
  }
  return { platforms, bullets: redundant ? [] : bullets }
}

function readTagText(block: string, tagName: string): string {
  const re = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i')
  const match = re.exec(block)
  return match ? (match[1] ?? '').trim() : ''
}

function readLinkHref(block: string): string {
  const match = /<link\b[^>]+\bhref="([^"]+)"/i.exec(block)
  return match ? decodeHtmlEntities((match[1] ?? '').trim()) : ''
}

function extractTagFromEntry(href: string, id: string): string | null {
  const tagMatch = /\/releases\/tag\/([^/?#]+)/i.exec(href)
  if (tagMatch?.[1]) {
    try {
      return decodeURIComponent(tagMatch[1])
    }
    catch {
      return tagMatch[1]
    }
  }
  const slashIndex = id.lastIndexOf('/')
  if (slashIndex !== -1 && slashIndex < id.length - 1)
    return id.slice(slashIndex + 1).trim() || null
  return null
}

function sanitizeReleaseUrl(href: string, githubRepo: string): string {
  const fallback = `https://github.com/${githubRepo}/releases`
  const prefix = `https://github.com/${githubRepo}/releases/`
  if (href.startsWith(prefix))
    return href
  return fallback
}

function normalizeIsoDate(raw: string): string | null {
  if (!raw)
    return null
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

export interface PublishedRelease {
  tag: string
  title: string
  date: string
  html: string
}

export function publishedChangelogEntries(releases: PublishedRelease[], source: AppChangelogSource): AppChangelogEntry[] {
  return releases
    .filter(({ tag }) => tag.startsWith(source.releaseTagPrefix ?? ''))
    .map(({ tag, title, date, html }) => ({
      id: `${source.githubRepo}:${tag}`,
      tag,
      title,
      date: normalizeIsoDate(date),
      url: `${source.githubReleasesUrl}/tag/${encodeURIComponent(tag)}`,
      ...releaseDetails(html, tag, title, source.githubRepo),
      source: 'releases' as const,
    }))
}

export function parseGitHubReleasesAtom(
  xml: string,
  options: { githubRepo: string, releaseTagPrefix?: string, limit?: number },
): AppChangelogEntry[] {
  const { githubRepo, limit = 30 } = options
  const entries: AppChangelogEntry[] = []
  const entryRe = /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi
  let match: RegExpExecArray | null = entryRe.exec(xml)

  while (match !== null && entries.length < limit) {
    const block = match[1] ?? ''
    const id = decodeHtmlEntities(readTagText(block, 'id'))
    const href = readLinkHref(block)
    const rawTitle = decodeHtmlEntities(readTagText(block, 'title'))
    const rawContent = readTagText(block, 'content')
    const decodedContent = decodeHtmlEntities(rawContent)
    const updated = normalizeIsoDate(readTagText(block, 'updated'))
    const tag = extractTagFromEntry(href, id)
    if (options.releaseTagPrefix && !tag?.startsWith(options.releaseTagPrefix)) {
      match = entryRe.exec(xml)
      continue
    }
    const title = rawTitle || tag || '未命名版本'
    const url = sanitizeReleaseUrl(href, githubRepo)

    // Skip raw commit-only tag stubs (e.g. web-v0.1.7 without a GitHub Release body).
    const strippedLines = stripHtmlTags(decodedContent)
    const hasStructuredHtml = /<(?:ul|ol|h[23])\b/i.test(decodedContent)
    if (tag && title === tag && !hasStructuredHtml && CONVENTIONAL_COMMIT_STUB_RE.test(strippedLines)) {
      match = entryRe.exec(xml)
      continue
    }

    entries.push({
      id: id || `${githubRepo}:${tag ?? title}`,
      tag,
      title,
      date: updated,
      url,
      ...releaseDetails(rawContent, tag, title, githubRepo),
      source: 'releases-atom',
    })

    match = entryRe.exec(xml)
  }

  return entries
}

export function parseChangelogMarkdownUpcoming(
  markdown: string,
  options: { githubRepo: string, changelogFileUrl?: string },
): AppChangelogEntry[] {
  const { githubRepo } = options
  const cleaned = markdown.replace(/<!--[\s\S]*?-->/g, '').replace(/\r\n?/g, '\n')
  const lines = cleaned.split('\n')
  const sections: Array<{ heading: string, bullets: string[] }> = []
  let current: { heading: string, bullets: string[] } | null = null

  for (const line of lines) {
    const headingMatch = /^##\s+(\S.*)$/.exec(line)
    if (headingMatch) {
      if (current)
        sections.push(current)
      current = { heading: (headingMatch[1] ?? '').trim(), bullets: [] }
      continue
    }
    if (!current)
      continue
    const bulletMatch = /^\s*[-*]\s+(\S.*)$/.exec(line)
    if (bulletMatch)
      current.bullets.push((bulletMatch[1] ?? '').trim())
  }
  if (current)
    sections.push(current)

  const changelogFileUrl = options.changelogFileUrl ?? `https://github.com/${githubRepo}/blob/main/CHANGELOG.md`
  const entries: AppChangelogEntry[] = []

  for (const section of sections) {
    if (!/未发布|unreleased/i.test(section.heading))
      continue
    const bullets = dedupeBullets(section.bullets)
    if (bullets.length === 0)
      continue
    entries.push({
      id: `${githubRepo}:upcoming:${section.heading}`,
      tag: null,
      title: section.heading,
      date: null,
      url: changelogFileUrl,
      platforms: inferPlatformsFromRelease(null, section.heading, githubRepo),
      bullets,
      upcoming: true,
      source: 'changelog-md',
    })
  }

  return entries
}

export function mergeChangelogEntries(
  upcoming: AppChangelogEntry[],
  released: AppChangelogEntry[],
): AppChangelogEntry[] {
  const sortedReleased = released
    .map((entry, index) => ({
      entry,
      index,
      time: entry.date ? Date.parse(entry.date) : 0,
    }))
    .sort((a, b) => {
      if (Number.isNaN(a.time) && Number.isNaN(b.time))
        return a.index - b.index
      if (Number.isNaN(a.time))
        return 1
      if (Number.isNaN(b.time))
        return -1
      return b.time !== a.time ? b.time - a.time : a.index - b.index
    })
    .map(item => item.entry)

  return [...upcoming, ...sortedReleased]
}
