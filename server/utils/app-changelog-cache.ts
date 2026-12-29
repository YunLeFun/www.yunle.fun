import type { Storage } from 'unstorage'
import type { AppChangelogEntry, AppChangelogResponse, AppChangelogSource } from '../../shared/utils/app-changelog'
import { mergeChangelogEntries, parseChangelogMarkdownUpcoming, parseGitHubReleasesAtom } from '../../shared/utils/app-changelog'
import { withRequestDeadline } from '../../shared/utils/http'
import { fetchPublishedReleases } from './app-release-history'

export const CHANGELOG_STORAGE = 'app-changelogs'
const FRESH_MS = 600_000
const RETRY_MS = 30_000
const PREVIEW_WAIT_MS = 500

interface Part {
  entries: AppChangelogEntry[]
  syncedAt: number
  nextPage?: number
}

interface Snapshot {
  released?: Part
  upcoming?: Part
}

type ChangelogStorage = Pick<Storage, 'getItem' | 'setItem'>

// Only configured sources can reach these maps. Share the raw feed across products,
// but never share their parsed snapshots (e.g. studio-* and merch-*).
const requests = new Map<string, Promise<string>>()
const refreshes = new Map<string, Promise<Snapshot>>()
const retryAfter = new Map<string, number>()

function fetchText(url: string, kind: keyof Snapshot): Promise<string> {
  const pending = requests.get(url)
  if (pending)
    return pending
  const atom = kind === 'released'
  const request = withRequestDeadline(atom ? 5000 : 4000, async (signal) => {
    const response = await fetch(url, {
      signal,
      credentials: 'omit',
      redirect: 'error',
      headers: { accept: atom ? 'application/atom+xml, application/xml, text/xml' : 'text/plain' },
    })
    if (!response.ok)
      throw new Error(`HTTP ${response.status}`)
    return await response.text()
  }).finally(() => requests.delete(url))
  requests.set(url, request)
  return request
}

async function fetchPart(source: AppChangelogSource, kind: keyof Snapshot, page: number, cold = false): Promise<Part | undefined> {
  try {
    let entries: AppChangelogEntry[]
    if (kind === 'released') {
      try {
        return await fetchPublishedReleases(source, page)
      }
      catch (error) {
        // A known good snapshot with real publication dates beats a feed of edit dates.
        if (!cold || page > 1 || (error instanceof Error && error.name === 'TimeoutError'))
          throw error
      }
      const xml = await fetchText(`${source.githubReleasesUrl}.atom`, kind)
      if (!/<feed\b/i.test(xml) || !/<\/feed>\s*$/i.test(xml))
        throw new Error('Invalid feed')
      entries = parseGitHubReleasesAtom(xml, source).filter(entry => entry.tag)
    }
    else {
      if (page !== 1 || !source.changelogFileUrl)
        return
      const url = source.changelogFileUrl.replace(
        `https://github.com/${source.githubRepo}/blob/main/`,
        `https://raw.githubusercontent.com/${source.githubRepo}/main/`,
      )
      const markdown = await fetchText(url, kind)
      if (!/^#{1,2}\s+\S/m.test(markdown))
        throw new Error('Invalid markdown')
      entries = parseChangelogMarkdownUpcoming(markdown, source)
    }
    return { entries, syncedAt: Date.now() }
  }
  catch (error) {
    const reason = error instanceof Error && (/^HTTP \d+$/.test(error.message) || /^Invalid (?:feed|markdown)$/.test(error.message))
      ? error.message
      : error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'unavailable'
    console.warn(`[app-changelog] ${source.slug} ${kind}: ${reason}`)
  }
}

function needsRefresh(snapshot: Snapshot): boolean {
  const cutoff = Date.now() - FRESH_MS
  return !snapshot.released || snapshot.released.syncedAt <= cutoff
    || Boolean(snapshot.upcoming?.entries.length && snapshot.upcoming.syncedAt <= cutoff)
}

function hasEntries(snapshot: Snapshot): boolean {
  return Boolean(snapshot.released?.entries.length || snapshot.upcoming?.entries.length)
}

async function sync(storage: ChangelogStorage, key: string, source: AppChangelogSource, previous: Snapshot, page: number): Promise<Snapshot> {
  const cutoff = Date.now() - FRESH_MS
  const [released, upcoming] = await Promise.all([
    previous.released && previous.released.syncedAt > cutoff ? previous.released : fetchPart(source, 'released', page, !previous.released),
    previous.upcoming && previous.upcoming.syncedAt > cutoff ? previous.upcoming : fetchPart(source, 'upcoming', page),
  ])
  // Cache a valid empty feed for the usual TTL, but never let a failure or
  // an unrelated feed window erase published history.
  // A valid Markdown file with no pending changes, however, clears its old section.
  const next: Snapshot = {
    released: !released?.entries.length && previous.released?.entries.length ? previous.released : released,
    upcoming: upcoming ?? previous.upcoming,
  }
  if ((next.released || next.upcoming?.entries.length) && (next.released !== previous.released || next.upcoming !== previous.upcoming)) {
    await storage.setItem(key, next).catch(() => console.warn(`[app-changelog] ${source.slug} snapshot write failed`))
  }
  if (needsRefresh(next) && hasEntries(next))
    retryAfter.set(key, Date.now() + RETRY_MS)
  else
    retryAfter.delete(key)
  return next
}

function toResponse(source: AppChangelogSource, snapshot: Snapshot): AppChangelogResponse {
  const { released, upcoming } = snapshot
  const times = [released, upcoming].flatMap(part => part?.entries.length ? [part.syncedAt] : [])
  const syncedAt = times.length ? Math.min(...times) : released?.syncedAt
  return {
    slug: source.slug,
    appName: source.appName,
    githubRepo: source.githubRepo,
    githubReleasesUrl: source.githubReleasesUrl,
    changelogFileUrl: source.changelogFileUrl,
    fetchedAt: syncedAt === undefined ? null : new Date(syncedAt).toISOString(),
    nextPage: released?.nextPage,
    entries: mergeChangelogEntries(upcoming?.entries ?? [], released?.entries ?? []),
    stale: times.some(time => time <= Date.now() - FRESH_MS),
    degraded: !released,
  }
}

/** Prefer the last good sync. Page previews can hand a slow cold start off to the browser. */
export async function loadAppChangelog(
  storage: ChangelogStorage,
  source: AppChangelogSource,
  options: { page?: number, mode?: 'preview' | 'wait', waitUntil?: (promise: Promise<unknown>) => void } = {},
): Promise<AppChangelogResponse> {
  const page = options.page ?? 1
  const key = `${CHANGELOG_STORAGE}:${source.githubRepo}:${source.releaseTagPrefix ?? 'all'}:${source.slug}:${page}.json`
  const previous = await storage.getItem<Snapshot>(key).catch(() => null) ?? {}
  if (!needsRefresh(previous) || (hasEntries(previous) && (retryAfter.get(key) ?? 0) > Date.now()))
    return toResponse(source, previous)

  let job = refreshes.get(key)
  if (!job) {
    job = sync(storage, key, source, previous, page).finally(() => refreshes.delete(key))
    refreshes.set(key, job)
  }
  if (hasEntries(previous) && options.mode !== 'wait') {
    options.waitUntil?.(job)
    return toResponse(source, previous)
  }
  if (options.mode === 'preview') {
    // Bound only the SSR wait. The shared upstream request has its own deadline.
    const ready = await withRequestDeadline(PREVIEW_WAIT_MS, () => job).catch((error) => {
      if (error?.name !== 'TimeoutError')
        throw error
      return null
    })
    if (ready)
      return toResponse(source, ready)
    options.waitUntil?.(job)
    return { ...toResponse(source, previous), pending: true, degraded: false }
  }
  return toResponse(source, await job)
}
