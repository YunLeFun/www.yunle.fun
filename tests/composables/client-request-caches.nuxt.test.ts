// @vitest-environment nuxt
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearAppTipsClientCache, useAppTips } from '../../app/composables/useAppTips'
import { clearFollowClientCache, useFollow } from '../../app/composables/useFollow'

const h = vi.hoisted(() => ({
  callRest: vi.fn(),
  coinRefresh: vi.fn(),
  user: { value: { id: 'viewer-1' } as { id: string } | null },
}))

mockNuxtImport('useYunleRest', () => () => h.callRest)
mockNuxtImport('useTcbAuth', () => () => ({ user: h.user }))
mockNuxtImport('useCoin', () => () => ({ refresh: h.coinRefresh }))

describe('client request caches & deduplication', () => {
  beforeEach(() => {
    clearAppTipsClientCache()
    clearFollowClientCache()
    h.callRest.mockReset()
    h.coinRefresh.mockReset().mockResolvedValue(null)
    h.user.value = { id: 'viewer-1' }
  })

  it('deduplicates, caches, and invalidates app support stats on tip()', async () => {
    let resolveSupport!: (val: unknown) => void
    h.callRest.mockImplementationOnce(() => new Promise((resolve) => {
      resolveSupport = resolve
    }))

    const tips = useAppTips()
    const p1 = tips.getAppSupport('app-1')
    const p2 = tips.getAppSupport('app-1')
    expect(h.callRest).toHaveBeenCalledTimes(1)

    resolveSupport({ appId: 'app-1', totalCoins: 3, supporterCount: 2, tipCount: 3, tippedByMe: false, myCoins: 0 })
    const [s1, s2] = await Promise.all([p1, p2])
    expect(s1).toEqual(s2)

    // Subsequent read hits cache
    await tips.getAppSupport('app-1')
    expect(h.callRest).toHaveBeenCalledTimes(1)

    // Tip invalidates cached support stats
    h.callRest.mockResolvedValueOnce({ balance: 9, tipped: 1, slot: 1, remainingToday: 1, isNewSupporter: true, deduped: false })
    await tips.tip('app-1')
    expect(h.coinRefresh).toHaveBeenCalledWith({ force: true })

    h.callRest.mockResolvedValueOnce({ appId: 'app-1', totalCoins: 4, supporterCount: 3, tipCount: 4, tippedByMe: true, myCoins: 1 })
    const refreshed = await tips.getAppSupport('app-1')
    expect(refreshed?.totalCoins).toBe(4)
    expect(h.callRest).toHaveBeenCalledTimes(3)
  })

  it('deduplicates, caches, and invalidates follow relations on follow/unfollow', async () => {
    h.callRest.mockResolvedValueOnce({ isFollowing: false, isFollowedBy: false })

    const social = useFollow()
    const [r1, r2] = await Promise.all([
      social.getRelation('target-1'),
      social.getRelation('target-1'),
    ])
    expect(h.callRest).toHaveBeenCalledTimes(1)
    expect(r1).toEqual({ isFollowing: false, isFollowedBy: false })
    expect(r2).toEqual({ isFollowing: false, isFollowedBy: false })

    // Cached read
    await social.getRelation('target-1')
    expect(h.callRest).toHaveBeenCalledTimes(1)

    // Follow invalidates relation cache
    h.callRest.mockResolvedValueOnce({ isFollowing: true, followersCount: 11 })
    await social.follow('target-1')

    h.callRest.mockResolvedValueOnce({ isFollowing: true, isFollowedBy: false })
    const next = await social.getRelation('target-1')
    expect(next.isFollowing).toBe(true)
    expect(h.callRest).toHaveBeenCalledTimes(3)
  })
})
