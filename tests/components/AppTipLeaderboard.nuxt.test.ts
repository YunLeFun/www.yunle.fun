// @vitest-environment nuxt
import type { AppRecord } from '../../app/types/app'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AppTipLeaderboard from '../../app/components/AppTipLeaderboard.vue'

const h = vi.hoisted(() => ({
  getOfficialApps: vi.fn(),
  requestFetch: vi.fn(),
  intersectionCallback: null as null | ((entries: Array<{ isIntersecting: boolean }>) => void),
}))

vi.mock('~/composables/usePublicApps', () => ({
  usePublicApps: () => ({ getOfficialApps: h.getOfficialApps }),
}))

mockNuxtImport('useRequestFetch', () => () => h.requestFetch)

mockNuxtImport('useIntersectionObserver', () => (_target: unknown, callback: (entries: Array<{ isIntersecting: boolean }>) => void) => {
  h.intersectionCallback = callback
  return { stop: vi.fn() }
})

function makeApp(slug: string, name: string, marketShortName?: string): AppRecord {
  return {
    _id: `id-${slug}`,
    ownerId: 'owner',
    ownerLogin: 'YunYouJun',
    name,
    slug,
    ...(marketShortName ? { marketShortName } : {}),
    isPublic: true,
    createdAt: 1,
    updatedAt: 2,
  }
}

describe('appTipLeaderboard', () => {
  beforeEach(() => {
    h.intersectionCallback = null
    h.getOfficialApps.mockReset().mockResolvedValue([])
    h.requestFetch.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('resolves app names and links from stable catalog identities with only 1 leaderboard request (no N+1)', async () => {
    h.requestFetch.mockImplementation(async (url: string) => {
      if (url.endsWith('/v1/billing/tips/leaderboard')) {
        return {
          items: [
            { appId: 'ai-sfc', totalCoins: 42, supporterCount: 7, tipCount: 10 },
            { appId: 'fc', totalCoins: 18, supporterCount: 3, tipCount: 4 },
          ],
        }
      }
      throw new Error(`Unexpected request: ${url}`)
    })

    const apps = [
      makeApp('ai-sfc', 'AI 春联', 'ai-sfc'),
      makeApp('fc', 'FC 红白机', 'fc'),
    ]
    const wrapper = await mountSuspended(AppTipLeaderboard, {
      props: { apps, limit: 10 },
    })
    h.intersectionCallback?.([{ isIntersecting: true }])
    await flushPromises()

    expect(h.requestFetch).toHaveBeenCalledTimes(1)
    expect(h.requestFetch).toHaveBeenCalledWith(
      'https://api.yunle.fun/v1/billing/tips/leaderboard',
      expect.objectContaining({ query: { limit: 10 } }),
    )
    expect(h.getOfficialApps).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('AI 春联')
    expect(wrapper.text()).toContain('FC 红白机')
    expect(wrapper.get('a[href="/apps/ai-sfc"]').exists()).toBe(true)
    expect(wrapper.get('a[href="/apps/fc"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('fetches getOfficialApps once when apps prop is omitted and only falls back for missing entries', async () => {
    h.getOfficialApps.mockResolvedValue([makeApp('ai-sfc', 'AI 春联', 'ai-sfc')])
    h.requestFetch.mockImplementation(async (url: string) => {
      if (url.endsWith('/v1/billing/tips/leaderboard')) {
        return {
          items: [
            { appId: 'ai-sfc', totalCoins: 42, supporterCount: 7, tipCount: 10 },
            { appId: 'community-app', totalCoins: 5, supporterCount: 1, tipCount: 1 },
          ],
        }
      }
      if (url.endsWith('/v1/apps/public/community-app')) {
        return { app: makeApp('community-app', '社区应用') }
      }
      throw new Error(`Unexpected request: ${url}`)
    })

    const wrapper = await mountSuspended(AppTipLeaderboard, {
      props: { limit: 10 },
    })
    h.intersectionCallback?.([{ isIntersecting: true }])
    await flushPromises()

    expect(h.getOfficialApps).toHaveBeenCalledTimes(1)
    expect(h.requestFetch).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('AI 春联')
    expect(wrapper.text()).toContain('社区应用')
    wrapper.unmount()
  })

  it('authoritatively resolves owner-scoped slug collisions via public endpoint without trusting local slug guesses', async () => {
    const apps: AppRecord[] = [
      { ...makeApp('shared-slug', 'Official Local Slug Only'), _id: 'id-1', ownerLogin: 'YunYouJun' },
      { ...makeApp('other', 'Alice Market App', 'short-alice'), _id: 'id-2', ownerLogin: 'alice' },
    ]
    h.requestFetch.mockImplementation(async (url: string) => {
      if (url.endsWith('/v1/billing/tips/leaderboard')) {
        return {
          items: [
            { appId: 'short-alice', totalCoins: 30, supporterCount: 5, tipCount: 6 },
            { appId: 'shared-slug', totalCoins: 10, supporterCount: 2, tipCount: 2 },
          ],
        }
      }
      if (url.endsWith('/v1/apps/public/shared-slug')) {
        return { app: { ...makeApp('shared-slug', 'Community Market Short App', 'shared-slug'), _id: 'id-3', ownerLogin: 'bob' } }
      }
      throw new Error(`Unexpected request: ${url}`)
    })

    const wrapper = await mountSuspended(AppTipLeaderboard, {
      props: { apps, limit: 10 },
    })
    h.intersectionCallback?.([{ isIntersecting: true }])
    await flushPromises()

    expect(h.requestFetch).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('Alice Market App')
    expect(wrapper.text()).toContain('Community Market Short App')
    expect(wrapper.text()).not.toContain('Official Local Slug Only')
    wrapper.unmount()
  })
})
