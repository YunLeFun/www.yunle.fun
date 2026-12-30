import type { HomeLayout } from '~/composables/useCloudHome'
import type { AppRecord } from '~/types/app'
import { getPublicOfficialSlug } from '~/config/apps'

/** Older layouts store short names. Resolve them for display without rewriting synced references. */
export function indexHomeApps(market: AppRecord[], scoped: AppRecord[], sources: HomeLayout['applicationSources'] = []) {
  const byReference = new Map([...market, ...scoped].map(app => [app._id, app]))
  const apps = [...byReference.values()]
  const authorReferences = new Set(sources.map(source => source.appId))
  const aliases = new Map<string, AppRecord | null>()

  // Only public projections can supply a legacy alias. Never guess between authors or replace an ID.
  for (const app of market) {
    const shortName = getPublicOfficialSlug(app)
    if (!shortName)
      continue
    // Native layouts reserve yun-home for the former built-in smart home client.
    const keys = [shortName, app.slug].filter(key => key !== 'yun-home')
    if (shortName === 'home' && /^https:\/\/home\.yunle\.fun\/?$/.test(app.websiteUrl ?? ''))
      keys.push('yun-home')
    for (const key of keys) {
      if (!key || byReference.has(key) || authorReferences.has(key))
        continue
      const current = aliases.get(key)
      aliases.set(key, current === undefined || current?._id === app._id ? app : null)
    }
  }
  for (const [key, app] of aliases) {
    if (app)
      byReference.set(key, app)
  }
  return { apps, byReference }
}
