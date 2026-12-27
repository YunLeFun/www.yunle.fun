import type { AppRecord } from '../../app/types/app'
import { describe, expect, it } from 'vitest'
import { appExplorerMeta } from '../../app/config/app-explorer'
import { appGuides, getAppGuide } from '../../app/config/app-guides'
import { withPublicDescription } from '../../app/utils/public-app-description'

const listing: AppRecord = {
  _id: 'test',
  slug: 'play',
  marketShortName: 'play',
  name: '云乐坊间',
  ownerLogin: 'YunLeFun',
  isPublic: true,
  createdAt: 0,
  updatedAt: 0,
}

describe('public app guides', () => {
  it('uses distinct copy, classified listings and valid links between guides', () => {
    const entries = Object.entries(appGuides)
    expect(new Set(entries.map(([, guide]) => guide.summary)).size).toBe(entries.length)
    for (const [slug, guide] of entries) {
      expect(appExplorerMeta[slug]?.category).toBeTruthy()
      expect(guide.related[0]).not.toBe(slug)
      expect(Object.hasOwn(appGuides, guide.related[0])).toBe(true)
      expect(guide.summary.length).toBeGreaterThan(45)
      expect(guide.intro.length).toBeLessThan(guide.summary.length)
      expect(appExplorerMeta[slug]?.tagline).toBeTruthy()
      expect(guide.answer).not.toContain(guide.summary)
    }
  })

  it('does not attach official copy to namespaced, private or delisted apps', () => {
    expect(getAppGuide(listing)).toBe(appGuides.play)
    for (const fields of [
      { marketShortName: undefined },
      { marketShortName: 'constructor' },
      { ownerLogin: 'another-author' },
      { isPublic: false },
      { audience: 'workshop' },
      { publicationStatus: 'suspended' },
      { publicationStatus: 'delisted' },
    ] as Partial<AppRecord>[]) {
      expect(getAppGuide({ ...listing, ...fields })).toBeNull()
    }
  })

  it('replaces only the synthetic catalog description without mutating the record', () => {
    const test = { ...listing, isOfficial: true, marketShortName: 'everything-generator', description: '生产合成测试' }
    expect(withPublicDescription(test).description).toContain('万物生成器')
    expect(test.description).toBe('生产合成测试')
    const corrected = { ...test, description: '新介绍' }
    expect(withPublicDescription(corrected)).toBe(corrected)
    expect(withPublicDescription({ ...test, isOfficial: false }).description).toBe('生产合成测试')
  })
})
