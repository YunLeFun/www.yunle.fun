import type { AppRecord } from '../../app/types/app'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getAppLandingConfig, getCuratedAppLandings } from '../../app/config/app-landings'
import {
  buildProductCatalogItems,
  buildUnifiedExploreItems,
  filterCloudApps,
  filterUnifiedExploreItems,
  isEligibleCloudApp,
  isSsoCatalogApp,
} from '../../app/utils/app-catalog'
import {
  clearPublicAppsClientCache,
  getCachedOfficialApps,
  getCachedPublicApp,
  seedOfficialAppsCache,
} from '../../app/utils/public-apps-client'
import { CURATED_PRODUCT_SLUGS } from '../../shared/config/products'
import { isConfirmedAppRemovalError } from '../../shared/utils/app-availability'

function makeApp(slug: string, overrides: Partial<AppRecord> = {}): AppRecord {
  return {
    _id: `real-${slug}`,
    _openid: 'owner',
    ownerId: 'owner',
    ownerLogin: 'YunLeFun',
    name: slug,
    slug,
    marketShortName: slug,
    websiteUrl: `https://${slug}.yunle.fun`,
    isOfficial: true,
    isPublic: true,
    audience: 'public',
    publicationStatus: 'published',
    createdAt: 1,
    updatedAt: 2,
    ...overrides,
  }
}

describe('app catalog admission, dedupe, and cache isolation', () => {
  beforeEach(() => {
    clearPublicAppsClientCache()
  })

  it('keeps curated landing configs synchronized with shared CURATED_PRODUCT_SLUGS', () => {
    const landings = getCuratedAppLandings()
    expect(landings.map(item => item.slug)).toEqual([...CURATED_PRODUCT_SLUGS])
    for (const landing of landings)
      expect(landing.productGroup).toBeTruthy()
  })

  it('admits only launchable public official cloud apps and excludes curated products and pad', () => {
    const validPlay = makeApp('play', { name: '云乐坊间' })
    const curatedCook = makeApp('cook', { name: '云食册' })
    const curatedAlias = makeApp('comments', { name: '云言别名' })
    const workshop = makeApp('private-tool', { audience: 'workshop' })
    const suspended = makeApp('paused', { publicationStatus: 'suspended' })
    const priv = makeApp('secret', { isPublic: false })
    const missingMarketSlug = makeApp('owner-only', { marketShortName: undefined })
    const nativeOnlyPad = makeApp('pad', { clients: { web: false }, websiteUrl: 'https://pad.yunle.fun' })

    expect(isEligibleCloudApp(validPlay)).toBe(true)
    expect(isEligibleCloudApp(curatedCook)).toBe(false)
    expect(isEligibleCloudApp(curatedAlias)).toBe(false)
    expect(isEligibleCloudApp(workshop)).toBe(false)
    expect(isEligibleCloudApp(suspended)).toBe(false)
    expect(isEligibleCloudApp(priv)).toBe(false)
    expect(isEligibleCloudApp(missingMarketSlug)).toBe(false)
    expect(isEligibleCloudApp(nativeOnlyPad)).toBe(false)

    expect(filterCloudApps([
      validPlay,
      curatedCook,
      curatedAlias,
      workshop,
      suspended,
      priv,
      missingMarketSlug,
      nativeOnlyPad,
    ]).map(item => item.slug)).toEqual(['play'])
  })

  it('recognizes SSO slug aliases such as yunjian -> cms', () => {
    expect(isSsoCatalogApp('yunjian')).toBe(true)
    expect(isSsoCatalogApp('cms')).toBe(true)
    expect(isSsoCatalogApp('play')).toBe(true)
    expect(isSsoCatalogApp('unknown-mini-app')).toBe(false)
  })

  it('builds product catalog without resurrecting delisted products and hides yunyan changelog', () => {
    const realCook = makeApp('cook', { name: '云食册（实时）' })
    const delistedLife = makeApp('life', { publicationStatus: 'delisted' })
    const items = buildProductCatalogItems([realCook, delistedLife])

    expect(items.find(item => item.slug === 'cook')?.record.name).toBe('云食册（实时）')
    expect(items.find(item => item.slug === 'life')).toBeUndefined()
    const yunyan = items.find(item => item.slug === 'yunyan')
    expect(yunyan?.primaryCta.label).toBe('打开 Kotodama 后台')
    expect(yunyan?.changelogPath).toBeNull()
  })

  it('keeps unsupported changelogs and inferred release links out of curated product pages', () => {
    const catalog = buildProductCatalogItems([])
    for (const slug of ['yunyan', 'life']) {
      const item = catalog.find(product => product.slug === slug)
      expect(item?.changelogPath).toBeNull()
      expect(item?.meta.changelogPath).toBeNull()
      expect(item?.meta.clients.githubReleasesUrl).toBeNull()
    }
    expect(catalog.find(item => item.slug === 'life')?.meta.clients.iosTestFlightUrl).toBeTruthy()
    expect(catalog.find(item => item.slug === 'yunmerch')?.changelogPath).toBe('/apps/yunmerch/changelog')
  })

  it('merges products and cloud apps once per canonical slug and supports alias search', () => {
    const items = buildUnifiedExploreItems([
      makeApp('cook', { name: '云食册' }),
      makeApp('play', { name: '云乐坊间' }),
      makeApp('pad', { name: '云板', clients: { web: false }, websiteUrl: 'https://pad.yunle.fun' }),
    ])

    const slugs = items.map(item => item.canonicalSlug)
    expect(new Set(slugs).size).toBe(slugs.length)
    expect(filterUnifiedExploreItems(items, 'comments', 'products').map(item => item.canonicalSlug)).toEqual(['yunyan'])
    expect(filterUnifiedExploreItems(items, 'merch', 'products').map(item => item.canonicalSlug)).toEqual(['yunmerch'])
    expect(filterUnifiedExploreItems(items, '作品保护', 'products').map(item => item.canonicalSlug)).toContain('saier')
    expect(items.find(item => item.canonicalSlug === 'pad')?.hasWebEntry).toBe(false)

    // Removed canonical product suppresses matching alias too (even when alias appears published).
    const withRemovedAndAlias = buildUnifiedExploreItems([
      makeApp('yunmerch', { isPublic: false, publicationStatus: 'suspended' }),
      makeApp('merch', { name: '云造旧别名', isPublic: true, publicationStatus: 'published' }),
    ])
    expect(withRemovedAndAlias.find(item => item.canonicalSlug === 'yunmerch')).toBeUndefined()
  })

  it('never caches static fallback records and prevents stale inflight requests from overwriting cleared cache', async () => {
    const fallbackTodo = makeApp('todo', { _id: 'official-todo', name: 'Fallback Todo' })
    const realTodo = makeApp('todo', { _id: 'db-todo', name: 'Real Todo' })
    seedOfficialAppsCache([fallbackTodo, realTodo])

    const fetcher = vi.fn().mockResolvedValue(realTodo)
    const cached = await getCachedPublicApp('todo', fetcher)
    expect(cached?._id).toBe('db-todo')
    expect(fetcher).not.toHaveBeenCalled()

    clearPublicAppsClientCache()
    let resolveStale!: (value: AppRecord[]) => void
    const stalePromise = getCachedOfficialApps(() => new Promise<AppRecord[]>((resolve) => {
      resolveStale = resolve
    }))

    clearPublicAppsClientCache()
    const freshList = [makeApp('play', { _id: 'fresh-play' })]
    await getCachedOfficialApps(async () => freshList)
    resolveStale([makeApp('old', { _id: 'stale-old' })])
    await stalePromise

    const after = await getCachedOfficialApps(async () => [])
    expect(after.map(app => app._id)).toEqual(['fresh-play'])
  })

  it('suppresses externally confirmed removed flagships, avoids login UID fallbacks, and requires verified native clients for download CTAs', () => {
    const items = buildProductCatalogItems([], undefined, { removedSlugs: ['cook'] })
    expect(items.find(item => item.slug === 'cook')).toBeUndefined()

    const searchItems = buildUnifiedExploreItems([
      makeApp('merch', { name: '云造旧别名', isPublic: true, publicationStatus: 'published' }),
    ], undefined, { removedSlugs: ['yunmerch'] })
    expect(searchItems.find(item => item.canonicalSlug === 'yunmerch')).toBeUndefined()

    const yunyanFallback = getAppLandingConfig('yunyan')?.fallbackRecord
    expect(yunyanFallback?.ownerLogin).toBe('YunLeFun')
    expect(yunyanFallback?.ownerId).toBeUndefined()
    expect(yunyanFallback?.ownerUid).toBeUndefined()
    expect(yunyanFallback?._openid).toBeUndefined()

    // releasePrefix alone does not prove a manifest is available.
    const prefixOnly = buildProductCatalogItems([
      makeApp('yunmerch', {
        name: '云造',
        websiteUrl: 'https://merch.yunle.fun',
        clients: { releasePrefix: 'yunmerch' },
      }),
    ])
    const yunmerch = prefixOnly.find(item => item.slug === 'yunmerch')
    expect(yunmerch?.primaryCta.label).toBe('打开网页版')
    expect(yunmerch?.primaryCta.to).toBeUndefined()

    expect(isConfirmedAppRemovalError({ statusCode: 410 })).toBe(true)
    expect(isConfirmedAppRemovalError({ statusCode: 403 })).toBe(true)
    expect(isConfirmedAppRemovalError({ statusCode: 404, data: { reasonCode: 'delisted' } })).toBe(true)
    expect(isConfirmedAppRemovalError({ statusCode: 404, data: { code: 'APP_SUSPENDED' } })).toBe(true)
    expect(isConfirmedAppRemovalError({ statusCode: 404 })).toBe(false)
    expect(isConfirmedAppRemovalError({ statusCode: 502 })).toBe(false)
  })
})
