import { describe, expect, it } from 'vitest'
import { getAppChangelogPath, getAppDetailPath, getOfficialEntryPath } from '../../app/utils/appRoutes'

describe('application detail URLs', () => {
  it('gives different owners independent URLs for the same slug', () => {
    expect(getAppDetailPath({ ownerLogin: 'Alice', slug: 'sponsors' })).toBe('/u/alice/apps/sponsors')
    expect(getAppDetailPath({ ownerLogin: 'Bob', slug: 'sponsors' })).toBe('/u/bob/apps/sponsors')
    expect(getAppDetailPath({ ownerLogin: 'Alice', slug: 'todo' })).toBe('/u/alice/apps/todo')
  })

  it('keeps all official market short names under /apps and resolves aliases', () => {
    expect(getAppDetailPath({ ownerLogin: 'YunLeFun', slug: 'todo', marketShortName: 'todo' })).toBe('/apps/todo')
    expect(getAppDetailPath({ ownerLogin: 'YunLeFun', slug: 'comments', marketShortName: 'comments' })).toBe('/apps/yunyan')
    expect(getAppDetailPath({ ownerLogin: 'Bob', slug: 'sponsors', marketShortName: 'bob-sponsors' })).toBe('/apps/bob-sponsors')
    expect(getOfficialEntryPath('yunbox')).toBe('/apps/yunbox')
    expect(getOfficialEntryPath('play')).toBe('/apps/play')
  })

  it('routes changelogs under /apps/:slug/changelog and resolves aliases', () => {
    expect(getAppChangelogPath('cook')).toBe('/apps/cook/changelog')
    expect(getAppChangelogPath('merch')).toBe('/apps/yunmerch/changelog')
    expect(getAppChangelogPath('demo')).toBe('/apps/demo/changelog')
  })

  it('encodes path segments and preserves legacy references without an owner', () => {
    expect(getAppDetailPath({ ownerLogin: 'alice', slug: 'a/b?c' })).toBe('/u/alice/apps/a%2Fb%3Fc')
    expect(getAppDetailPath({ slug: 'sponsors' })).toBe('/apps/sponsors')
    expect(getAppDetailPath({ slug: 'yunyan' })).toBe('/apps/yunyan')
  })
})
