// @vitest-environment nuxt
import type { AppRecord } from '../app/types/app'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useApps } from '../app/composables/useApps'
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

  it('reads private metadata directly from api.yunle.fun using the authenticated owner token', async () => {
    currentUser.value = { id: 'alice-id', login: 'Alice' }
    requestFetch.mockResolvedValue({ items: [app('Alice', false)] })
    await expect(useApps().getAppBySlug('sponsors', 'alice')).resolves.toEqual(app('Alice', false))
    expect(requestFetch).toHaveBeenCalledWith('https://api.yunle.fun/v1/apps/mine', {
      headers: { Authorization: 'Bearer test-owner-token' },
      timeout: 10_000,
      retry: 0,
    })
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
