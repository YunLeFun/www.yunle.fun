import type { AppChangelogResponse, AppChangelogSource } from '../../shared/utils/app-changelog'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveAppChangelogSnapshot } from '../../app/utils/app-changelog-snapshot'
import { APP_CHANGELOG_SOURCES, parseGitHubReleasesAtom } from '../../shared/utils/app-changelog'

const merch = APP_CHANGELOG_SOURCES.yunmerch!
const studio = APP_CHANGELOG_SOURCES.saier!

function response(source: AppChangelogSource, version = 'v2'): AppChangelogResponse {
  const xml = `<entry><link href="${source.githubReleasesUrl}/tag/${source.releaseTagPrefix}${version}"/></entry>`
  return {
    ...source,
    fetchedAt: '2026-12-29T12:00:00.000Z',
    entries: parseGitHubReleasesAtom(xml, source),
    stale: false,
    degraded: false,
  }
}

describe('public changelog browser fallback', () => {
  const copies = new Map<string, string>()
  beforeEach(() => {
    copies.clear()
    vi.stubGlobal('localStorage', { getItem: (key: string) => copies.get(key), setItem: (key: string, value: string) => copies.set(key, value) })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('prefers the most recent successful copy across server instances without mixing products', () => {
    const latest = response(merch)
    expect(resolveAppChangelogSnapshot(merch, latest)).toBe(latest)
    expect(resolveAppChangelogSnapshot(studio, undefined)).toBeUndefined()
    const fromBuild = { ...response(merch, 'v1'), fetchedAt: '2026-12-28T00:00:00Z', stale: true }
    const fromMemory = { ...response(merch, 'v3'), fetchedAt: '2026-12-30T00:00:00Z', stale: true }
    expect(resolveAppChangelogSnapshot(merch, fromBuild)).toEqual({ ...latest, stale: true })
    expect(resolveAppChangelogSnapshot(merch, fromMemory)).toBe(fromMemory)
    const degraded = { ...latest, entries: [], degraded: true, fetchedAt: null }
    expect(resolveAppChangelogSnapshot(merch, degraded)).toEqual({ ...latest, stale: true })
    expect(resolveAppChangelogSnapshot(merch, undefined)).toEqual({ ...latest, stale: true })
    const refreshed = { ...fromMemory, stale: false }
    resolveAppChangelogSnapshot(merch, refreshed)
    expect(resolveAppChangelogSnapshot(merch, undefined)).toEqual(fromMemory)
    expect(copies.size).toBe(1)
  })

  it('ignores damaged entries, untrusted links, other release prefixes and blocked storage', () => {
    const current = response(merch)
    resolveAppChangelogSnapshot(merch, current)
    const key = [...copies.keys()][0]!
    for (const raw of [
      '{',
      JSON.stringify({ ...current, fetchedAt: 'invalid' }),
      JSON.stringify(response(studio)),
      JSON.stringify({ ...current, entries: [{ ...current.entries[0], url: 'https://other.example/' }] }),
      JSON.stringify({ ...current, entries: [{ ...current.entries[0], platforms: null }] }),
      JSON.stringify({ ...current, nextPage: 'unsafe' }),
      JSON.stringify({ ...current, entries: [{ ...current.entries[0], bullets: ['a'], groups: [{ category: 'random', start: 0 }] }] }),
      JSON.stringify({ ...current, entries: [{ ...current.entries[0], bullets: ['a'], groups: [{ category: 'fix', start: 12 }] }] }),
    ]) {
      copies.set(key, raw)
      expect(resolveAppChangelogSnapshot(merch, undefined)).toBeUndefined()
    }
    vi.stubGlobal('localStorage', null)
    expect(resolveAppChangelogSnapshot(merch, current)).toBe(current)
    expect(resolveAppChangelogSnapshot(merch, undefined)).toBeUndefined()
  })
})
