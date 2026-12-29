import type { AppChangelogSource, PublishedRelease } from '../../shared/utils/app-changelog'
import { decodeHtmlEntities, publishedChangelogEntries, stripHtmlTags } from '../../shared/utils/app-changelog'
import { withRequestDeadline } from '../../shared/utils/http'

interface ReleasePage {
  releases: PublishedRelease[]
  more: boolean
}

// Match GitHub's public list page size so the same page can be read during API rate limits.
const PAGE_SIZE = 10
const requests = new Map<string, Promise<ReleasePage>>()

function fromApi(data: unknown): PublishedRelease[] {
  if (!Array.isArray(data))
    throw new Error('Invalid release list')
  const releases: PublishedRelease[] = []
  for (const row of data) {
    if (row?.draft || row?.published_at === null)
      continue
    if (!row || typeof row.tag_name !== 'string' || !row.tag_name
      || typeof row.published_at !== 'string' || !Number.isFinite(Date.parse(row.published_at))
      || !(row.body_html === null || typeof row.body_html === 'string')) {
      throw new Error('Invalid release')
    }
    releases.push({
      tag: row.tag_name,
      title: typeof row.name === 'string' && row.name.trim() ? row.name : row.tag_name,
      date: row.published_at,
      html: row.body_html ?? '',
    })
  }
  return releases
}

// The Atom timestamp is the last edit, which changes on a notes-only backfill.
// Only use the release's own timestamp. Never render upstream HTML in the browser.
export function parsePublicReleasePage(html: string): ReleasePage {
  const releases: PublishedRelease[] = []
  for (const [, section] of html.matchAll(/<section\b[^>]+\bid="release-[^"]*"[^>]*>([\s\S]*?)<\/section>/gi)) {
    const link = /<a\b[^>]+href="\/[^"]+\/releases\/tag\/([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(section!)
    const date = /<relative-time\b[^>]+datetime="([^"]+)"/i.exec(section!)?.[1]
    if (!link?.[1] || !date || !Number.isFinite(Date.parse(date)))
      throw new Error('Invalid release')
    const tag = decodeURIComponent(decodeHtmlEntities(link[1]))
    const body = /<div\b[^>]+data-test-selector="body-content"[^>]*>([\s\S]*?)<\/div>/i.exec(section!)?.[1]
    releases.push({ tag, title: stripHtmlTags(link[2] ?? '') || tag, date, html: body ?? '' })
  }
  if (!releases.length)
    throw new Error('Invalid release list')
  return { releases, more: /<a\b[^>]+class="next_page"[^>]*rel="next"/i.test(html) }
}

async function fetchPage(source: AppChangelogSource, page: number, signal: AbortSignal): Promise<ReleasePage> {
  const options = { signal, credentials: 'omit', redirect: 'error' } as const
  const url = `https://api.github.com/repos/${source.githubRepo}/releases?per_page=${PAGE_SIZE}&page=${page}`
  const response = await fetch(url, {
    ...options,
    headers: { 'accept': 'application/vnd.github.html+json', 'user-agent': 'yunle.fun-changelog' },
  })
  if (response.status === 403 || response.status === 429) {
    const fallback = await fetch(`${source.githubReleasesUrl}?page=${page}`, options)
    if (fallback.ok)
      return parsePublicReleasePage(await fallback.text())
  }
  if (!response.ok)
    throw new Error(`HTTP ${response.status}`)
  return {
    releases: fromApi(JSON.parse(await response.text())),
    more: /rel="next"/.test(response.headers.get('link') ?? ''),
  }
}

/** Share each in-flight page, then isolate products before caching or counting them. */
export async function fetchPublishedReleases(source: AppChangelogSource, page: number) {
  const key = `${source.githubRepo}:${page}`
  let request = requests.get(key)
  if (!request) {
    request = withRequestDeadline(5000, signal => fetchPage(source, page, signal)).finally(() => requests.delete(key))
    requests.set(key, request)
  }
  const result = await request
  const entries = publishedChangelogEntries(result.releases, source)
  const atStart = source.firstReleaseTags?.every(tag => entries.some(entry => entry.tag === tag))
  return {
    entries,
    nextPage: result.more && !atStart ? page + 1 : undefined,
    syncedAt: Date.now(),
  }
}
