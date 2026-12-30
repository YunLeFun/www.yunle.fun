import type { AppRecord } from '../../app/types/app'
import { describe, expect, it } from 'vitest'
import { pruneHome } from '../../app/composables/useCloudHome'
import { indexHomeApps } from '../../app/utils/home-apps'

const published: AppRecord = {
  _id: 'record-1',
  name: '小云状态码',
  ownerLogin: 'YunLeFun',
  marketShortName: 'http',
  slug: 'status-codes',
  isPublic: true,
  publicationStatus: 'published',
  createdAt: 1,
  updatedAt: 1,
}

describe('cloud home application references', () => {
  it('matches old market and app short names without duplicating the catalog or exposing drafts', () => {
    const draft = { ...published, name: '草稿' }
    const { apps, byReference } = indexHomeApps([published], [draft], [])
    expect(apps).toEqual([draft])
    expect(byReference.get('record-1')).toBe(draft)
    expect(byReference.get('http')).toBe(published)
    expect(byReference.get('status-codes')).toBe(published)
  })

  it('gives exact IDs priority and skips ambiguous names or references with an explicit source', () => {
    const other = { ...published, _id: 'record-2', marketShortName: 'tools' }
    const exact = { ...published, _id: 'http', isPublic: false }
    const { byReference } = indexHomeApps([published, other], [exact], [{ appId: 'tools', ownerLogin: 'someone' }])
    expect(byReference.get('http')).toBe(exact)
    expect(byReference.has('tools')).toBe(false)
    expect(byReference.has('status-codes')).toBe(false)
  })

  it('resolves the reserved yun-home reference only through the published Home entry', () => {
    const home = { ...published, slug: 'home', marketShortName: 'home', websiteUrl: 'https://home.yunle.fun/' }
    const other = { ...published, _id: 'other', slug: 'yun-home', websiteUrl: 'https://example.org/' }
    expect(indexHomeApps([home], []).byReference.get('yun-home')).toBe(home)
    expect(indexHomeApps([other], []).byReference.has('yun-home')).toBe(false)
    expect(indexHomeApps([{ ...home, websiteUrl: other.websiteUrl }], []).byReference.has('yun-home')).toBe(false)
    expect(indexHomeApps([home], [], [{ appId: 'yun-home', ownerLogin: 'alice' }]).byReference.has('yun-home')).toBe(false)
  })

  it('never uses a short name to revive an unavailable or scoped app', () => {
    for (const app of [
      { ...published, isPublic: false },
      { ...published, publicationStatus: 'delisted' as const },
      { ...published, ownerLogin: 'third-party' },
    ]) {
      expect(indexHomeApps([app], [], []).byReference.has('http')).toBe(false)
    }
    expect(indexHomeApps([], [published], []).byReference.has('http')).toBe(false)
  })
})

describe('cloud home edits', () => {
  it('retains native folders and source ownership for all remaining references', () => {
    const result = pruneHome({
      installedApps: [{ appId: 'a' }],
      dockApps: [{ appId: 'b' }],
      recentApps: [{ appId: 'c', usedAt: 1 }],
      folders: [{ id: 'first', name: '工作', appIds: ['a', 'removed'] }, { id: 'second', name: '游戏', appIds: ['removed'] }],
      applicationSources: ['a', 'b', 'c', 'removed'].map(appId => ({ appId, ownerLogin: 'alice' })),
    })
    expect(result.folders).toEqual([{ id: 'first', name: '工作', appIds: ['a'] }])
    expect(result.applicationSources.map(source => source.appId)).toEqual(['a', 'b', 'c'])
  })
})
