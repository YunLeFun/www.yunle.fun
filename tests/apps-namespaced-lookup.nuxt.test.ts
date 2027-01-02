// @vitest-environment nuxt
import type { AppRecord } from '../app/types/app'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useApps } from '../app/composables/useApps'
import { clearOwnedAppsClientCache } from '../app/utils/owned-apps-client'
import { clearPublicAppsClientCache } from '../app/utils/public-apps-client'

const { requestFetch, currentUser } = vi.hoisted(() => ({ requestFetch: vi.fn(), currentUser: { value: null as { id: string, login: string } | null } }))
mockNuxtImport('useYunleAuthClient', () => () => ({
  getSession: async () => ({
    data: { session: { access_token: 'test-owner-token', refresh_token: '', expires_at: Date.now() + 60_000, user: { id: 'alice-id' } } },
    error: null,
  }),
}))
mockNuxtImport('useTcbAuth', () => () => ({ user: currentUser }))
mockNuxtImport('useRequestFetch', () => () => requestFetch)
function app(ownerLogin: string, isPublic = true): AppRecord {
  return {
    _id: `${ownerLogin}-sponsors`,
    ownerLogin,
    slug: 'sponsors',
    name: 'Sponsors',
    isPublic,
    createdAt: 1,
    updatedAt: 1,
  }
}

describe('namespaced application lookup and direct api.yunle.fun calls', () => {
  beforeEach(() => {
    clearPublicAppsClientCache()
    clearOwnedAppsClientCache()
    requestFetch.mockReset()
    currentUser.value = null
  })

  it('resolves the same slug within the requested owner, including historical casing', async () => {
    requestFetch.mockResolvedValue({ items: [app('Bob'), app('Alice')] })
    await expect(useApps().getAppBySlug('sponsors', 'alice')).resolves.toEqual(app('Alice'))
    expect(requestFetch).toHaveBeenCalledWith('https://api.yunle.fun/v1/markets/personal/alice', {
      timeout: 5_000,
      retry: 1,
    })
  })

  it('never falls back to another owner or exposes a private app', async () => {
    requestFetch.mockResolvedValue({ items: [app('Bob'), app('Alice', false)] })
    await expect(useApps().getAppBySlug('sponsors', 'alice')).resolves.toBeNull()
    expect(requestFetch).toHaveBeenCalledTimes(1)
  })

  it('treats a missing owner as not found and preserves upstream failures', async () => {
    requestFetch.mockRejectedValueOnce({ statusCode: 404 })
    await expect(useApps().getAppBySlug('sponsors', 'missing')).resolves.toBeNull()
    requestFetch.mockRejectedValueOnce({ statusCode: 503 })
    await expect(useApps().getAppBySlug('sponsors', 'alice')).rejects.toMatchObject({ statusCode: 503 })
  })

  it('reads private metadata directly from /v1/apps/mine/:slug using the authenticated owner token', async () => {
    currentUser.value = { id: 'alice-id', login: 'Alice' }
    requestFetch.mockResolvedValue({ app: app('Alice', false) })
    await expect(useApps().getAppBySlug('sponsors', 'alice')).resolves.toEqual(app('Alice', false))
    expect(requestFetch).toHaveBeenCalledTimes(1)
    expect(requestFetch).toHaveBeenCalledWith('https://api.yunle.fun/v1/apps/mine/sponsors', {
      headers: { Authorization: 'Bearer test-owner-token' },
      timeout: 10_000,
      retry: 0,
    })
  })

  it('short-circuits getUserApps fallback when authenticated owner lookup returns 404', async () => {
    currentUser.value = { id: 'alice-id', login: 'Alice' }
    requestFetch.mockRejectedValueOnce({ statusCode: 404 })

    await expect(useApps().getAppBySlug('missing', 'alice')).resolves.toBeNull()
    expect(requestFetch).toHaveBeenCalledTimes(1)
    expect(requestFetch).toHaveBeenCalledWith('https://api.yunle.fun/v1/apps/mine/missing', {
      headers: { Authorization: 'Bearer test-owner-token' },
      timeout: 10_000,
      retry: 0,
    })
  })

  it('rethrows non-404 errors from /v1/apps/mine/:slug without falling back to getUserApps', async () => {
    currentUser.value = { id: 'alice-id', login: 'Alice' }
    for (const statusCode of [401, 403, 503]) {
      requestFetch.mockRejectedValueOnce({ statusCode })
      await expect(useApps().getAppBySlug('sponsors', 'alice')).rejects.toMatchObject({ statusCode })
    }
    expect(requestFetch).toHaveBeenCalledTimes(3)
    expect(requestFetch.mock.calls.every(call => String(call[0]).includes('/v1/apps/mine/sponsors'))).toBe(true)
  })

  it('deduplicates concurrent getMyAppBySlug calls, caches within TTL, respects bypassCache, and isolates users', async () => {
    currentUser.value = { id: 'alice-id', login: 'Alice' }
    let resolveFetch!: (value: { app: AppRecord }) => void
    requestFetch.mockReturnValueOnce(new Promise<{ app: AppRecord }>((resolve) => {
      resolveFetch = resolve
    }))

    const appsApi = useApps()
    const p1 = appsApi.getMyAppBySlug('sponsors')
    const p2 = appsApi.getMyAppBySlug('sponsors')
    await vi.waitFor(() => expect(requestFetch).toHaveBeenCalledTimes(1))

    resolveFetch({ app: app('Alice', false) })
    await expect(Promise.all([p1, p2])).resolves.toEqual([app('Alice', false), app('Alice', false)])

    // Subsequent call within TTL returns cached record without issuing a request.
    await expect(appsApi.getMyAppBySlug('sponsors')).resolves.toEqual(app('Alice', false))
    expect(requestFetch).toHaveBeenCalledTimes(1)

    // bypassCache forces a fresh lookup.
    const updatedAliceApp = { ...app('Alice', false), name: 'Sponsors v2' }
    requestFetch.mockResolvedValueOnce({ app: updatedAliceApp })
    await expect(appsApi.getMyAppBySlug('sponsors', { bypassCache: true })).resolves.toEqual(updatedAliceApp)
    expect(requestFetch).toHaveBeenCalledTimes(2)

    // Switching to another user must never read Alice's cached private record.
    currentUser.value = { id: 'bob-id', login: 'Bob' }
    requestFetch.mockResolvedValueOnce({ app: app('Bob', false) })
    await expect(appsApi.getMyAppBySlug('sponsors')).resolves.toEqual(app('Bob', false))
    expect(requestFetch).toHaveBeenCalledTimes(3)

    // Clearing cache invalidates entries for subsequent lookups.
    clearOwnedAppsClientCache()
    requestFetch.mockResolvedValueOnce({ app: app('Bob', true) })
    await expect(appsApi.getMyAppBySlug('sponsors')).resolves.toEqual(app('Bob', true))
    expect(requestFetch).toHaveBeenCalledTimes(4)
  })

  it('seeds owned-app cache from getMyApps and invalidates on deleteApp', async () => {
    currentUser.value = { id: 'alice-id', login: 'Alice' }
    const catalog = Array.from({ length: 20 }, (_, i) => ({
      ...app('Alice', false),
      _id: `alice-app-${i}`,
      slug: i === 0 ? 'sponsors' : `app-${i}`,
      writeVersion: 'v1',
    }))

    requestFetch.mockResolvedValueOnce({ items: catalog })
    await useApps().getMyApps()
    expect(requestFetch).toHaveBeenCalledTimes(1)

    // Cached from getMyApps -> 0 additional requests.
    await expect(useApps().getAppBySlug('sponsors', 'alice')).resolves.toEqual(catalog[0])
    expect(requestFetch).toHaveBeenCalledTimes(1)

    // deleteApp invalidates the owned-app cache.
    requestFetch.mockResolvedValueOnce({})
    await useApps().deleteApp('alice-app-0', 'v1')
    requestFetch.mockRejectedValueOnce({ statusCode: 404 })
    await expect(useApps().getAppBySlug('sponsors', 'alice')).resolves.toBeNull()
    expect(requestFetch).toHaveBeenCalledTimes(3)
    expect(requestFetch).toHaveBeenLastCalledWith('https://api.yunle.fun/v1/apps/mine/sponsors', {
      headers: { Authorization: 'Bearer test-owner-token' },
      timeout: 10_000,
      retry: 0,
    })
  })

  it('transfers O(1) single-app payload instead of O(N) full-list scans on cold lookup and retries', async () => {
    currentUser.value = { id: 'alice-id', login: 'Alice' }
    let recordsTransferred = 0
    const singleRecord = app('Alice', false)
    requestFetch.mockImplementation((url: string) => {
      if (url === 'https://api.yunle.fun/v1/apps/mine/sponsors') {
        recordsTransferred += 1
        return { app: singleRecord }
      }
      if (url === 'https://api.yunle.fun/v1/apps/mine/new-app') {
        throw Object.assign(new Error('not found'), { statusCode: 404 })
      }
      throw new Error(`unexpected full-list fetch: ${url}`)
    })

    // Cold detail lookup: 1 request, 1 record transferred (down from 2 full-list fetches / 2N records).
    await expect(useApps().getAppBySlug('sponsors', 'alice')).resolves.toEqual(singleRecord)
    expect(requestFetch).toHaveBeenCalledTimes(1)
    expect(recordsTransferred).toBe(1)

    // Missing / ?new=1 retry loop (3 attempts): 3 single-app requests, 0 getUserApps fallbacks (down from 6 full-list fetches).
    requestFetch.mockClear()
    for (let attempt = 0; attempt < 3; attempt++)
      await expect(useApps().getAppBySlug('new-app', 'alice', { bypassCache: attempt > 0 })).resolves.toBeNull()

    expect(requestFetch).toHaveBeenCalledTimes(3)
    expect(requestFetch.mock.calls.every(call => call[0] === 'https://api.yunle.fun/v1/apps/mine/new-app')).toBe(true)
  })

  it('keeps old slug references resolvable via direct public lookup', async () => {
    requestFetch.mockResolvedValue({ app: app('Alice') })
    await expect(useApps().getAppBySlug('sponsors')).resolves.toEqual(app('Alice'))
    expect(requestFetch).toHaveBeenCalledWith('https://api.yunle.fun/v1/apps/public/sponsors', {
      timeout: 5_000,
      retry: 1,
    })
  })

  it('throws 410 instead of falling back when public lookup reports delisted or suspended', async () => {
    requestFetch.mockRejectedValueOnce(Object.assign(new Error('App delisted'), {
      statusCode: 404,
      data: {
        code: 'APP_UNAVAILABLE',
        reasonCode: 'delisted',
      },
    }))

    await expect(useApps().getAppBySlug('cook')).rejects.toMatchObject({
      statusCode: 410,
      data: {
        code: 'APP_DELISTED',
        reasonCode: 'delisted',
      },
    })
  })

  it('fetches workshops overview and deletes apps directly against api.yunle.fun', async () => {
    currentUser.value = { id: 'alice-id', login: 'Alice' }
    const ownedWorkshop = { _id: '7KM2QX', ownerUid: 'alice-id', ownerName: 'Alice', name: 'Owned', joinPolicy: 'approval', status: 'active' }
    const joinedWorkshop = { _id: '8NP3RY', ownerName: 'Bob', name: 'Joined', joinPolicy: 'open', status: 'active' }

    requestFetch.mockImplementation((url: string) => {
      if (url === 'https://api.yunle.fun/v1/workshops/mine')
        return { management: { workshop: ownedWorkshop, pending: [{}], guests: [{}, {}], blocked: [] } }
      if (url === 'https://api.yunle.fun/v1/workshops/joined')
        return { items: [joinedWorkshop] }
      if (url === 'https://api.yunle.fun/v1/workshops/7KM2QX')
        return { surface: 'workshop', access: 'owner', workshop: ownedWorkshop, apps: [app('Alice')] }
      if (url === 'https://api.yunle.fun/v1/workshops/8NP3RY')
        return { surface: 'workshop', access: 'active', workshop: joinedWorkshop, apps: [app('Bob', false)] }
      if (url === 'https://api.yunle.fun/v1/apps/mine')
        return { items: [{ ...app('Alice'), _id: 'app-1', writeVersion: 'v9' }] }
      if (url === 'https://api.yunle.fun/v1/apps/app-1')
        return {}
      throw new Error(`unexpected url: ${url}`)
    })

    const overview = await useApps().getMyWorkshops()
    expect(overview.owned).toMatchObject({ access: 'owner', guestCount: 2, pendingCount: 1 })
    expect(overview.joined).toHaveLength(1)

    await useApps().deleteApp('app-1')
    expect(requestFetch).toHaveBeenLastCalledWith('https://api.yunle.fun/v1/apps/app-1', {
      method: 'DELETE',
      headers: { 'Authorization': 'Bearer test-owner-token', 'If-Match': '"v9"' },
      timeout: 10_000,
      retry: 0,
    })
  })
})
