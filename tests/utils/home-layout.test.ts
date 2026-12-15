import { describe, expect, it } from 'vitest'
import { pruneHome } from '../../app/composables/useCloudHome'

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
