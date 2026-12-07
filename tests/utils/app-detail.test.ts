import type { AppRecord } from '../../app/types/app'
import { describe, expect, it } from 'vitest'
import {
  buildAppHeroEyebrow,
  formatAppDate,
  formatDisplayUrl,
  isSafeHttpUrl,
  resolveAppDetailMeta,
  resolveSafeAppAccent,
  selectRelatedApps,
} from '../../app/utils/app-detail'

function makeApp(slug: string, overrides: Partial<AppRecord> = {}): AppRecord {
  return {
    _id: `id-${slug}`,
    ownerLogin: 'YunYouJun',
    name: slug,
    slug,
    description: `${slug} description`,
    isPublic: true,
    createdAt: 1780942778261,
    updatedAt: 1786219250579,
    ...overrides,
  }
}

describe('app-detail utilities', () => {
  describe('isSafeHttpUrl & formatDisplayUrl', () => {
    it('accepts http/https URLs and strips protocol and trailing slash for display', () => {
      expect(isSafeHttpUrl('https://ai-sfc.yunle.fun/')).toBe(true)
      expect(isSafeHttpUrl('http://localhost:3000/test/')).toBe(true)
      expect(formatDisplayUrl('https://ai-sfc.yunle.fun/')).toBe('ai-sfc.yunle.fun')
      expect(formatDisplayUrl('https://github.com/YunYouJun/ai-sfc/')).toBe('github.com/YunYouJun/ai-sfc')
    })

    it('rejects non-http(s) and invalid URLs', () => {
      expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false)
      expect(isSafeHttpUrl('data:text/html,hi')).toBe(false)
      expect(isSafeHttpUrl('not-a-url')).toBe(false)
      expect(isSafeHttpUrl('')).toBe(false)
      expect(isSafeHttpUrl(undefined)).toBe(false)
    })
  })

  describe('resolveSafeAppAccent', () => {
    it('keeps vivid hex colors', () => {
      expect(resolveSafeAppAccent('#ff4444', 'var(--ylf-dopa-blue)')).toBe('#ff4444')
      expect(resolveSafeAppAccent('#16a34a', 'var(--ylf-dopa-blue)')).toBe('#16a34a')
    })

    it('falls back for near-white, near-black, low-saturation, or invalid values', () => {
      const fallback = 'var(--ylf-dopa-cyan)'
      expect(resolveSafeAppAccent('#f7f7f7', fallback)).toBe(fallback)
      expect(resolveSafeAppAccent('#ffffff', fallback)).toBe(fallback)
      expect(resolveSafeAppAccent('#050505', fallback)).toBe(fallback)
      expect(resolveSafeAppAccent('#808080', fallback)).toBe(fallback)
      expect(resolveSafeAppAccent('not-hex', fallback)).toBe(fallback)
      expect(resolveSafeAppAccent(undefined, fallback)).toBe(fallback)
    })
  })

  describe('resolveAppDetailMeta', () => {
    it('enriches ai-sfc with explorer taxonomy, SSO status, official status, icon fallback chain, and safe links', () => {
      const app = makeApp('ai-sfc', {
        name: 'AI 春联',
        marketShortName: 'ai-sfc',
        themeColor: '#ff4444',
        logo: 'https://ai-sfc.yunle.fun/brand/ai-sfc-logo-256.png',
        emoji: '🧧',
        tags: [],
        githubRepo: 'YunYouJun/ai-sfc',
        websiteUrl: 'https://ai-sfc.yunle.fun/',
        supportUrl: 'https://support.yunle.fun/',
        privacyPolicyUrl: 'https://apps.yunle.fun/privacy',
        backupUrl: 'javascript:alert(1)',
        isOfficial: true,
      })

      const meta = resolveAppDetailMeta(app)

      expect(meta.category).toBe('inspiration')
      expect(meta.categoryLabel).toBe('灵感智能')
      expect(meta.tags).toEqual(['AI', 'Vue', '生成器'])
      expect(meta.featured).toBe(true)
      expect(meta.isOfficial).toBe(true)
      expect(meta.isSso).toBe(true)
      expect(meta.accent).toBe('#ff4444')
      expect(meta.iconCandidates[0]).toBe('https://ai-sfc.yunle.fun/brand/ai-sfc-logo-256.png')
      expect(meta.iconCandidates).toContain('https://yunlefun-cos-1253292018.cos.ap-shanghai.myqcloud.com/desktop/app-icons/v1/ai-sfc.webp')
      expect(meta.primaryUrl).toBe('https://ai-sfc.yunle.fun/')
      expect(meta.backupUrl).toBeNull()
      expect(meta.githubUrl).toBe('https://github.com/YunYouJun/ai-sfc')
      expect(meta.clients.githubReleasesUrl).toBe('https://github.com/YunYouJun/ai-sfc/releases')
      expect(meta.clients.hasNativeClients).toBe(false)
      expect(meta.supportUrl).toBe('https://support.yunle.fun/')
      expect(meta.privacyPolicyUrl).toBe('https://apps.yunle.fun/privacy')
      expect(meta.visibilityLabel).toBe('公开上架')
      expect(meta.isPublicListing).toBe(true)
      expect(buildAppHeroEyebrow(meta)).toEqual(['灵感智能', '官方', '精选'])
    })

    it('prefers non-empty record tags and handles non-public visibility', () => {
      const app = makeApp('custom-app', {
        ownerLogin: 'someone',
        isPublic: false,
        audience: 'workshop',
        tags: ['自定标签'],
        themeColor: '#f7f7f7',
      })

      const meta = resolveAppDetailMeta(app)

      expect(meta.tags).toEqual(['自定标签'])
      expect(meta.isOfficial).toBe(false)
      expect(meta.isSso).toBe(false)
      expect(meta.isPublicListing).toBe(false)
      expect(meta.visibilityLabel).toBe('坊客专属')
      expect(meta.accent).not.toBe('#f7f7f7')
      expect(buildAppHeroEyebrow(meta)).toEqual(['其他云朵'])
    })

    it('merges todo landing clients, runtime overrides, docsUrl, and rejects unsafe download URLs', () => {
      const app = makeApp('todo', {
        marketShortName: 'todo',
        name: '云待办',
        githubRepo: 'YunLeFun/todo',
        websiteUrl: 'https://todo.yunle.fun',
        themeColor: '#2563eb',
      })

      const meta = resolveAppDetailMeta(app, {
        clientOverrides: {
          ios: {
            appStoreUrl: 'https://apps.apple.com/app/id9999999999',
            testFlightUrl: 'javascript:alert(1)',
          },
          android: {
            apkUrl: 'https://github.com/YunLeFun/todo/releases/latest/download/yunle-todo.apk',
          },
        },
      })

      expect(meta.landing?.slug).toBe('todo')
      expect(meta.docsUrl).toBe('https://docs.yunle.fun/apps/todo')
      expect(meta.clients.hasNativeClients).toBe(true)
      expect(meta.clients.hasAnyDownloadLink).toBe(true)
      expect(meta.clients.iosAppStoreUrl).toBe('https://apps.apple.com/app/id9999999999')
      expect(meta.clients.iosTestFlightUrl).toBeNull()
      expect(meta.clients.androidApkUrl).toBe('https://github.com/YunLeFun/todo/releases/latest/download/yunle-todo.apk')
      expect(meta.clients.githubReleasesUrl).toBe('https://github.com/YunLeFun/todo/releases')
    })
  })

  describe('selectRelatedApps', () => {
    it('excludes the current app and prioritizes same category then featured apps', () => {
      const current = makeApp('ai-sfc')
      const catalog = [
        current,
        makeApp('sponsors'), // community
        makeApp('fc'), // play, featured
        makeApp('pixi-painter'), // inspiration, featured
        makeApp('cook'), // life
      ]

      const related = selectRelatedApps(current, catalog, 3)

      expect(related.map(item => item.slug)).toEqual(['pixi-painter', 'fc', 'sponsors'])
    })

    it('filters out private apps', () => {
      const current = makeApp('ai-sfc')
      const catalog = [
        current,
        makeApp('pixi-painter', { isPublic: false }),
        makeApp('cook'),
      ]

      const related = selectRelatedApps(current, catalog, 3)

      expect(related.map(item => item.slug)).toEqual(['cook'])
    })
  })

  describe('formatAppDate', () => {
    it('formats valid timestamps in Chinese locale and returns dash for invalid values', () => {
      expect(formatAppDate(1780942778261)).toMatch(/^\d{4}年\d{1,2}月\d{1,2}日$/)
      expect(formatAppDate(undefined)).toBe('—')
      expect(formatAppDate(0)).toBe('—')
      expect(formatAppDate(Number.NaN)).toBe('—')
    })
  })
})
