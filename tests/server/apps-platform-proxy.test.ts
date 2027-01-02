import type { AppRecord, WorkshopPublicInfo } from '../../app/types/app'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  fetchAppsPlatform: vi.fn(),
  requireAccessToken: vi.fn(),
  disableCaching: vi.fn(),
  setResponseHeader: vi.fn(),
}))

vi.stubGlobal('defineEventHandler', (handler: (event: unknown) => unknown) => handler)
vi.stubGlobal('getQuery', (event: { query: Record<string, string> }) => event.query)
vi.stubGlobal('getRouterParam', (event: { params: Record<string, string> }, key: string) => event.params[key])
vi.stubGlobal('createError', (input: { statusCode: number, message?: string }) =>
  Object.assign(new Error(input.message), input))
vi.stubGlobal('setResponseHeader', h.setResponseHeader)
vi.stubGlobal('disableSessionResponseCaching', h.disableCaching)
vi.stubGlobal('requireAppsPlatformAccessToken', h.requireAccessToken)
vi.stubGlobal('fetchAppsPlatform', h.fetchAppsPlatform)

const { default: personalHandler } = await import('../../server/api/apps-platform/personal.get')
const { default: mineHandler } = await import('../../server/api/apps-platform/mine.get')
const { default: mineBySlugHandler } = await import('../../server/api/apps-platform/mine/[slug].get')
const { default: workshopsHandler } = await import('../../server/api/apps-platform/workshops.get')

const publicApp: AppRecord = {
  _id: 'public-app',
  ownerLogin: 'alice',
  name: '主页应用',
  slug: 'home-app',
  isPublic: true,
  audience: 'public',
  createdAt: 1,
  updatedAt: 2,
}

const privateApp: AppRecord = {
  _id: 'private-app',
  ownerLogin: 'alice',
  name: '坊客应用',
  slug: 'workshop-app',
  isPublic: false,
  audience: 'workshop',
  createdAt: 1,
  updatedAt: 2,
}

const ownedWorkshop: WorkshopPublicInfo & { ownerUid: string } = {
  _id: '7KM2QX',
  ownerUid: 'owner-1',
  ownerName: 'Alice',
  name: 'Alice 的私人工坊',
  joinPolicy: 'approval',
  status: 'active',
}

const joinedWorkshop: WorkshopPublicInfo = {
  _id: '8NP3RY',
  ownerName: 'Bob',
  name: 'Bob 的私人工坊',
  joinPolicy: 'open',
  status: 'active',
}

describe('apps platform read proxies', () => {
  beforeEach(() => {
    h.fetchAppsPlatform.mockReset()
    h.requireAccessToken.mockReset().mockResolvedValue('viewer-token')
    h.disableCaching.mockReset()
    h.setResponseHeader.mockReset()
  })

  it('loads a public personal-home projection without forwarding private credentials', async () => {
    h.fetchAppsPlatform.mockResolvedValue({
      ownerLogin: 'alice',
      items: [publicApp],
    })

    await expect(personalHandler({ query: { login: 'alice' } } as never)).resolves.toEqual({
      ownerLogin: 'alice',
      items: [publicApp],
    })
    expect(h.fetchAppsPlatform).toHaveBeenCalledWith(
      expect.anything(),
      '/v1/markets/personal/alice',
    )
    expect(h.setResponseHeader).toHaveBeenCalledWith(
      expect.anything(),
      'cache-control',
      'no-store',
    )
  })

  it('delegates historical owner-login casing directly to main-api without catalog fallback', async () => {
    h.fetchAppsPlatform.mockImplementation((_event: unknown, path: string) => {
      if (path === '/v1/markets/personal/yunyoujun') {
        return {
          ownerLogin: 'YunYouJun',
          items: [{ ...publicApp, ownerLogin: 'YunYouJun' }],
        }
      }
      throw new Error(`unexpected path ${path}`)
    })

    await expect(personalHandler({ query: { login: 'yunyoujun' } } as never)).resolves.toMatchObject({
      ownerLogin: 'YunYouJun',
      items: [{ name: '主页应用' }],
    })
    expect(h.fetchAppsPlatform.mock.calls.map(call => call[1])).toEqual([
      '/v1/markets/personal/yunyoujun',
    ])
  })

  it('forwards the restored account token only for the private owner projection', async () => {
    h.fetchAppsPlatform.mockResolvedValue({ items: [privateApp] })

    await expect(mineHandler({} as never)).resolves.toEqual({ items: [privateApp] })
    expect(h.disableCaching).toHaveBeenCalledOnce()
    expect(h.fetchAppsPlatform).toHaveBeenCalledWith(
      expect.anything(),
      '/v1/apps/mine',
      'viewer-token',
    )
  })

  it('forwards single-app owner lookups to /v1/apps/mine/:slug with no-store and validates slugs', async () => {
    h.fetchAppsPlatform.mockResolvedValue({ app: privateApp })

    await expect(mineBySlugHandler({ params: { slug: 'workshop-app' } } as never)).resolves.toEqual({ app: privateApp })
    expect(h.disableCaching).toHaveBeenCalledOnce()
    expect(h.fetchAppsPlatform).toHaveBeenCalledWith(
      expect.anything(),
      '/v1/apps/mine/workshop-app',
      'viewer-token',
    )

    h.fetchAppsPlatform.mockClear()
    await expect(mineBySlugHandler({ params: { slug: '../secret' } } as never)).rejects.toMatchObject({
      statusCode: 400,
    })
    await expect(mineBySlugHandler({ params: { slug: '..' } } as never)).rejects.toMatchObject({
      statusCode: 400,
    })
    expect(h.fetchAppsPlatform).not.toHaveBeenCalled()

    h.fetchAppsPlatform.mockRejectedValueOnce(Object.assign(new Error('not found'), { statusCode: 404 }))
    await expect(mineBySlugHandler({ params: { slug: 'missing' } } as never)).rejects.toMatchObject({
      statusCode: 404,
    })
  })

  it('returns only summarized membership counts and authorized workshop app views', async () => {
    h.fetchAppsPlatform.mockImplementation((_event: unknown, path: string, token?: string) => {
      expect(token).toBe('viewer-token')
      if (path === '/v1/workshops/mine') {
        return {
          management: {
            workshop: ownedWorkshop,
            pending: [{ userUid: 'pending-user', private: 'not returned' }],
            guests: [{ userUid: 'guest-1' }, { userUid: 'guest-2' }],
            blocked: [{ userUid: 'blocked-user' }],
          },
        }
      }
      if (path === '/v1/workshops/joined')
        return { items: [joinedWorkshop] }
      if (path === '/v1/workshops/7KM2QX') {
        return {
          surface: 'workshop',
          access: 'owner',
          workshop: ownedWorkshop,
          apps: [publicApp, privateApp],
        }
      }
      if (path === '/v1/workshops/8NP3RY') {
        return {
          surface: 'workshop',
          access: 'active',
          workshop: joinedWorkshop,
          apps: [privateApp],
        }
      }
      throw new Error(`unexpected path ${path}`)
    })

    const result = await workshopsHandler({} as never)

    expect(result.owned).toMatchObject({
      access: 'owner',
      guestCount: 2,
      pendingCount: 1,
      apps: [publicApp, privateApp],
    })
    expect(result.joined).toEqual([{
      access: 'active',
      workshop: joinedWorkshop,
      apps: [privateApp],
    }])
    expect(JSON.stringify(result)).not.toContain('pending-user')
    expect(JSON.stringify(result)).not.toContain('blocked-user')
  })
})
