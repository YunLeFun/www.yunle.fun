// @vitest-environment nuxt
import type { AppRecord } from '../../app/types/app'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useApps } from '../../app/composables/useApps'
import { usePublicApps } from '../../app/composables/usePublicApps'
import { clearPublicAppsClientCache } from '../../app/utils/public-apps-client'

const { requestFetch } = vi.hoisted(() => ({
  requestFetch: vi.fn(),
}))

mockNuxtImport('useRequestFetch', () => () => requestFetch)

function makeApp(slug: string, overrides: Partial<AppRecord> = {}): AppRecord {
  return {
    _id: `id-${slug}`,
    ownerLogin: 'YunYouJun',
    name: slug,
    slug,
    isPublic: true,
    isOfficial: true,
    createdAt: 1,
    updatedAt: 2,
    ...overrides,
  }
}

describe('usePublicApps direct browser fetch', () => {
  beforeEach(() => {
    clearPublicAppsClientCache()
    requestFetch.mockReset()
  })

  it('fetches public official apps directly from api.yunle.fun on client and filters non-official items', async () => {
    requestFetch.mockResolvedValueOnce({
      items: [
        makeApp('cook', { isOfficial: true }),
        makeApp('community', { ownerLogin: 'other-user', isOfficial: false }),
      ],
    })

    const result = await usePublicApps().getOfficialApps()

    expect(requestFetch).toHaveBeenCalledWith('https://api.yunle.fun/v1/apps/public', {
      timeout: 5_000,
      retry: 1,
    })
    expect(result.map(item => item.slug)).toEqual(['cook'])
  })

  it('deduplicates concurrent official apps calls, reuses TTL cache, and supports bypassCache', async () => {
    let resolveFetch!: (val: { items: AppRecord[] }) => void
    requestFetch.mockImplementationOnce(() => new Promise((resolve) => {
      resolveFetch = resolve
    }))

    const api = usePublicApps()
    const p1 = api.getOfficialApps()
    const p2 = api.getOfficialApps()
    expect(requestFetch).toHaveBeenCalledTimes(1)

    resolveFetch({ items: [makeApp('cook', { marketShortName: 'cook' })] })
    const [r1, r2] = await Promise.all([p1, p2])
    expect(r1).toEqual(r2)

    // Subsequent call within TTL reuses cache
    await api.getOfficialApps()
    expect(requestFetch).toHaveBeenCalledTimes(1)

    // Safe cross-seeding: marketShortName/id hit cache without masking unverified slugs
    const byShortName = await useApps().getAppBySlug('cook')
    expect(byShortName?.slug).toBe('cook')
    expect(requestFetch).toHaveBeenCalledTimes(1)

    // Explicit bypass fetches fresh data
    requestFetch.mockResolvedValueOnce({ items: [makeApp('cook', { name: 'Cook Fresh' })] })
    const fresh = await api.getOfficialApps({ bypassCache: true })
    expect(requestFetch).toHaveBeenCalledTimes(2)
    expect(fresh[0]?.name).toBe('Cook Fresh')
  })

  it('probes missing curated slugs and distinguishes confirmed removals from plain 404 or upstream errors', async () => {
    const httpError = (statusCode: number, data?: Record<string, unknown>) =>
      Object.assign(new Error(`HTTP ${statusCode}`), { statusCode, ...(data ? { data } : {}) })

    requestFetch.mockImplementation((url: string) => {
      if (url.endsWith('/todo'))
        return Promise.reject(httpError(404, { reasonCode: 'delisted' }))
      if (url.endsWith('/yunyan'))
        return Promise.reject(httpError(404))
      if (url.endsWith('/life'))
        return Promise.reject(httpError(502))
      if (url.endsWith('/yunmerch'))
        return Promise.resolve({ app: makeApp('yunmerch', { publicationStatus: 'suspended' }) })
      return Promise.resolve({ app: makeApp('fallback') })
    })

    const removed = await usePublicApps().getRemovedCuratedSlugs([
      makeApp('cook', { marketShortName: 'cook' }),
    ])

    expect(removed).toContain('todo')
    expect(removed).toContain('yunmerch')
    expect(removed).not.toContain('yunyan')
    expect(removed).not.toContain('life')
    expect(removed).not.toContain('cook')
  })
})
