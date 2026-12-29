import type { AppChangelogEntry, AppChangelogResponse, AppChangelogSource } from '#shared/utils/app-changelog'
import { APP_CHANGELOG_PLATFORM_LABELS } from '#shared/utils/app-changelog'

function validEntry(entry: AppChangelogEntry, source: AppChangelogSource): boolean {
  if (!entry || typeof entry.id !== 'string' || typeof entry.title !== 'string' || typeof entry.url !== 'string'
    || !(entry.date === null || (typeof entry.date === 'string' && Number.isFinite(Date.parse(entry.date))))
    || !Array.isArray(entry.platforms) || !entry.platforms.every(p => typeof p === 'string' && Object.hasOwn(APP_CHANGELOG_PLATFORM_LABELS, p))
    || !Array.isArray(entry.bullets) || !entry.bullets.every(b => typeof b === 'string')) {
    return false
  }

  if (entry.source === 'changelog-md')
    return entry.upcoming === true && entry.tag === null && entry.url === source.changelogFileUrl
  return entry.source === 'releases-atom' && !entry.upcoming
    && typeof entry.tag === 'string' && entry.tag.startsWith(source.releaseTagPrefix ?? '')
    && (entry.url === source.githubReleasesUrl || entry.url.startsWith(`${source.githubReleasesUrl}/tag/`))
}

/** A different server instance may only have an older build snapshot. Keep one public copy per app. */
export function resolveAppChangelogSnapshot(
  source: AppChangelogSource,
  current: AppChangelogResponse | undefined,
): AppChangelogResponse | undefined {
  const key = `ylf:app-changelog:v1:${source.slug}`
  try {
    if (current && !current.stale && !current.degraded && current.entries.length && current.fetchedAt) {
      const { fetchedAt, entries } = current
      localStorage.setItem(key, JSON.stringify({ fetchedAt, entries }))
      return current
    }

    const raw = localStorage.getItem(key)
    if (!raw)
      return current
    const saved = JSON.parse(raw) as Partial<AppChangelogResponse> | null
    if (!saved || typeof saved.fetchedAt !== 'string' || !Number.isFinite(Date.parse(saved.fetchedAt))
      || !Array.isArray(saved.entries) || !saved.entries.length || !saved.entries.every(entry => validEntry(entry, source))) {
      return current
    }
    if (current?.entries.length && !current.degraded && current.fetchedAt && Date.parse(current.fetchedAt) >= Date.parse(saved.fetchedAt))
      return current
    return { ...source, entries: saved.entries, fetchedAt: saved.fetchedAt, stale: true, degraded: false }
  }
  catch {
    // Quota, blocked storage or an invalid previous value must not interrupt rendering.
    return current
  }
}
