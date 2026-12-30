import type { AppRecord } from '../../app/types/app'
import { describe, expect, it } from 'vitest'
import { appIcons } from '../../app/config/app-icons'
import { resolveLandingClientOverrides } from '../../app/config/app-landings'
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

    it('rejects non-http(s), credentials, non-strings, and invalid URLs', () => {
      expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false)
      expect(isSafeHttpUrl('data:text/html,hi')).toBe(false)
      expect(isSafeHttpUrl('https://user:pass@example.com')).toBe(false)
      expect(isSafeHttpUrl(123)).toBe(false)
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
      expect(meta.clients.iosTestFlightUrl).toBe('https://testflight.apple.com/join/5hP2TQn8')
      expect(meta.clients.iosStatusLabel).toBeNull()
      expect(meta.clients.androidApkUrl).toBe('https://github.com/YunLeFun/todo/releases/latest/download/yunle-todo.apk')
      expect(meta.clients.androidStatusLabel).toBeNull()
      expect(meta.clients.githubReleasesUrl).toBe('https://github.com/YunLeFun/todo/releases')
    })

    it('resolves saier desktop clients, runtime overrides, docsUrl, and rejects unsafe download URLs', () => {
      const app = makeApp('saier', {
        marketShortName: 'saier',
        name: '云绘',
        githubRepo: 'YunYouJun/saier',
        websiteUrl: 'https://saier.yunle.fun',
        themeColor: '#2563eb',
      })

      const meta = resolveAppDetailMeta(app, {
        clientOverrides: {
          macos: {
            dmgUrl: 'https://github.com/YunYouJun/saier/releases/latest/download/Saier-Studio.dmg',
          },
          windows: {
            installerUrl: 'javascript:alert(1)',
          },
        },
      })

      expect(meta.landing?.slug).toBe('saier')
      expect(meta.docsUrl).toBe('https://docs.saier.yunle.fun/')
      expect(meta.isSso).toBe(true)
      expect(meta.category).toBe('creative')
      expect(meta.clients.hasNativeClients).toBe(true)
      expect(meta.clients.hasMacosClient).toBe(true)
      expect(meta.clients.hasWindowsClient).toBe(true)
      expect(meta.clients.hasIosClient).toBe(false)
      expect(meta.clients.hasAndroidClient).toBe(false)
      expect(meta.clients.macosDmgUrl).toBe('https://github.com/YunYouJun/saier/releases/latest/download/Saier-Studio.dmg')
      expect(meta.clients.macosStatusLabel).toBeNull()
      expect(meta.clients.windowsInstallerUrl).toBe('https://github.com/YunYouJun/saier/releases/latest/download/Saier-Studio-windows-x86_64-setup.exe')
      expect(meta.clients.windowsStatusLabel).toBeNull()
      const override = 'https://dl.yunle.fun/saier/custom.exe'
      expect(resolveAppDetailMeta(app, { clientOverrides: { windows: { installerUrl: override } } }).clients.windowsInstallerUrl).toBe(override)
      expect(meta.clients.githubReleasesUrl).toBe('https://github.com/YunYouJun/saier/releases')
    })

    it('supports native-only apps without a Web client card', () => {
      const app = makeApp('native-only-demo', {
        name: '纯原生示例',
        clients: {
          web: false,
          ios: {
            minimumVersion: 'iOS 17+',
            appStoreUrl: 'https://apps.apple.com/app/id123',
          },
        },
      })

      const meta = resolveAppDetailMeta(app)

      expect(meta.primaryUrl).toBeNull()
      expect(meta.clients.hasWebClient).toBe(false)
      expect(meta.clients.hasNativeClients).toBe(true)
      expect(meta.clients.hasIosClient).toBe(true)
      expect(meta.clients.iosAppStoreUrl).toBe('https://apps.apple.com/app/id123')
    })

    it('keeps an explicit release link separate from an unconfigured changelog', () => {
      const meta = resolveAppDetailMeta(makeApp('yunyan', {
        marketShortName: 'yunyan',
        isOfficial: true,
        githubRepo: 'YunLeFun/ylf',
        clients: { githubReleasesUrl: 'https://github.com/YunLeFun/ylf/releases' },
      }))
      expect(meta.changelogPath).toBeNull()
      expect(meta.clients.githubReleasesUrl).toBe('https://github.com/YunLeFun/ylf/releases')
    })

    it('resolves cook and life curated landings cleanly', () => {
      const cookMeta = resolveAppDetailMeta(makeApp('cook', {
        marketShortName: 'cook',
        name: '云食册',
        websiteUrl: 'https://cook.yunyoujun.cn',
      }))
      expect(cookMeta.landing?.slug).toBe('cook')
      expect(cookMeta.docsUrl).toBe('https://cook.yunle.fun/')
      expect(cookMeta.privacyPolicyUrl).toBe('https://cook.yunle.fun/privacy')
      expect(cookMeta.clients.hasWebClient).toBe(true)
      expect(cookMeta.clients.iosAppStoreUrl).toBe('https://apps.apple.com/cn/app/id6824589542')
      expect(cookMeta.clients.androidStatusLabel).toBe('原生预览开发中')

      const lifeMeta = resolveAppDetailMeta(makeApp('life', {
        marketShortName: 'life',
        name: '云生',
      }))
      expect(lifeMeta.landing?.slug).toBe('life')
      expect(lifeMeta.primaryUrl).toBeNull()
      expect(lifeMeta.clients.hasWebClient).toBe(false)
      expect(lifeMeta.clients.hasNativeClients).toBe(true)
      expect(lifeMeta.clients.iosTestFlightUrl).toBe('https://testflight.apple.com/join/uDjccAxy')
      expect(lifeMeta.clients.hasAndroidClient).toBe(false)
      expect(lifeMeta.clients.androidStatusLabel).toBe('离线指南预览开发中')
      expect(lifeMeta.iconCandidates).toContain(appIcons.life)
    })

    it('rejects unverified download URLs (http, credentials, untrusted hosts)', () => {
      const app = makeApp('todo', {
        marketShortName: 'todo',
        name: '云待办',
        websiteUrl: 'https://todo.yunle.fun',
      })

      const meta = resolveAppDetailMeta(app, {
        clientOverrides: {
          ios: {
            appStoreUrl: 'https://evil.example.com/app/id1',
            testFlightUrl: 'https://user:pass@testflight.apple.com/join/abc',
          },
          android: {
            apkUrl: 'http://yunle.fun/app.apk',
          },
          macos: {
            appStoreUrl: 'https://evil.example.com/mac',
            dmgUrl: 'https://github.com/evil/repo/releases/download/v1/Todo.dmg',
          },
          windows: {
            storeUrl: 'https://apps.microsoft.com.example.com/detail/fake',
            installerUrl: 'https://other.myqcloud.com/Todo.exe',
            arm64Url: 'https://github.com/evil/repo/releases/download/v1/Todo.zip',
          },
          linux: {
            packageUrl: 'https://other.tcloudbase.com/Todo.AppImage',
          },
          githubReleasesUrl: 'https://evil.example.com/releases',
        },
      })

      expect(meta.clients.iosAppStoreUrl).toBeNull()
      expect(meta.clients.iosTestFlightUrl).toBe('https://testflight.apple.com/join/5hP2TQn8')
      expect(meta.clients.androidApkUrl).toBe('https://github.com/YunLeFun/todo/releases/latest/download/yunle-todo.apk')
      expect(meta.clients.macosAppStoreUrl).toBeNull()
      expect(meta.clients.windowsStoreUrl).toBeNull()
      expect(meta.clients.macosDmgUrl).toBe('https://github.com/YunLeFun/todo/releases/download/macos-v1.0.4/YunTodo-macOS-universal.dmg')
      expect(meta.clients.windowsInstallerUrl).toMatch(/^https:\/\/github\.com\/YunLeFun\/todo\/releases\/download\/windows-v.+\/yuntodo-windows-x64\.zip$/)
      expect(meta.clients.windowsArm64Url).toBe(meta.clients.windowsInstallerUrl?.replace('x64.zip', 'arm64.zip'))
      expect(meta.clients.linuxPackageUrl).toBeNull()
      expect(meta.clients.githubReleasesUrl).toBe('https://github.com/YunLeFun/todo/releases')
    })

    it('blocks unrelated publishers with matching slugs from inheriting official branding and landings', () => {
      const thirdPartyCook = makeApp('cook', {
        ownerLogin: 'someone',
        isOfficial: false,
        name: '我的私房菜',
        logo: 'https://someone.example.com/logo.png',
        websiteUrl: 'https://someone.example.com',
      })

      const meta = resolveAppDetailMeta(thirdPartyCook)

      expect(meta.isOfficial).toBe(false)
      expect(meta.isSso).toBe(false)
      expect(meta.featured).toBe(false)
      expect(meta.landing).toBeNull()
      expect(meta.iconCandidates).toEqual(['https://someone.example.com/logo.png'])
      expect(meta.iconCandidates).not.toContain(appIcons.cook)
    })

    it('keeps primaryUrl null and surfaces infoWebsiteUrl when web client is disabled', () => {
      const app = makeApp('life', {
        marketShortName: 'life',
        websiteUrl: 'https://life.yunle.fun',
        clients: {
          web: false,
        },
      })

      const meta = resolveAppDetailMeta(app)

      expect(meta.primaryUrl).toBeNull()
      expect(meta.infoWebsiteUrl).toBe('https://life.yunle.fun/')
      expect(meta.clients.hasWebClient).toBe(false)
      expect(meta.clients.hasNativeClients).toBe(true)
    })
  })

  describe('resolveLandingClientOverrides', () => {
    it('accepts a standalone Windows Store URL and combines desktop stores with installers', () => {
      const windowsStoreUrl = 'https://apps.microsoft.com/detail/TEST'
      expect(resolveLandingClientOverrides('todo', { todoWindowsStoreUrl: windowsStoreUrl }))
        .toEqual({ windows: { storeUrl: windowsStoreUrl } })
      const clientOverrides = resolveLandingClientOverrides('todo', {
        todoWindowsStoreUrl: windowsStoreUrl,
        todoWindowsInstallerUrl: 'https://yunle.fun/todo.msixbundle',
        todoMacosAppStoreUrl: 'https://apps.apple.com/app/id123',
        todoMacosDmgUrl: 'https://yunle.fun/todo.dmg',
      })
      const { clients } = resolveAppDetailMeta(makeApp('todo', { marketShortName: 'todo' }), { clientOverrides })
      expect(clients.windowsStoreUrl).toBe(windowsStoreUrl)
      expect(clients.windowsInstallerUrl).toBe('https://yunle.fun/todo.msixbundle')
      expect(clients.macosAppStoreUrl).toBe('https://apps.apple.com/app/id123')
      expect(clients.macosDmgUrl).toBe('https://yunle.fun/todo.dmg')
    })

    it('maps publicConfig keys for todo, saier, cook, and life and returns undefined when empty or unknown', () => {
      expect(resolveLandingClientOverrides('todo', {
        todoIosAppStoreUrl: ' https://apps.apple.com/app/id1 ',
        todoAndroidApkUrl: 'https://example.com/app.apk',
      })).toEqual({
        ios: { appStoreUrl: 'https://apps.apple.com/app/id1' },
        android: { apkUrl: 'https://example.com/app.apk' },
      })

      expect(resolveLandingClientOverrides('saier', {
        saierMacosDmgUrl: 'https://example.com/saier.dmg',
      })).toEqual({
        macos: { dmgUrl: 'https://example.com/saier.dmg' },
      })

      expect(resolveLandingClientOverrides('yunmerch', {
        yunmerchIosAppStoreUrl: 'https://apps.apple.com/app/id999',
        yunmerchMacosDmgUrl: 'https://example.com/yunmerch.dmg',
        yunmerchWindowsInstallerUrl: 'https://example.com/yunmerch-setup.exe',
      })).toEqual({
        ios: { appStoreUrl: 'https://apps.apple.com/app/id999' },
        macos: { dmgUrl: 'https://example.com/yunmerch.dmg' },
        windows: { installerUrl: 'https://example.com/yunmerch-setup.exe' },
      })

      expect(resolveLandingClientOverrides('cook', {
        cookAndroidApkUrl: 'https://example.com/cook.apk',
      })).toEqual({
        android: { apkUrl: 'https://example.com/cook.apk' },
      })

      expect(resolveLandingClientOverrides('life', {
        lifeIosAppStoreUrl: 'https://apps.apple.com/app/id6824286526',
      })).toEqual({
        ios: { appStoreUrl: 'https://apps.apple.com/app/id6824286526' },
      })

      expect(resolveLandingClientOverrides('saier', { saierMacosDmgUrl: '   ' })).toBeUndefined()
      expect(resolveLandingClientOverrides('unknown-slug', { todoIosAppStoreUrl: 'https://x.test' })).toBeUndefined()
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
        makeApp('electric-fan'), // life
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

  describe('manifest-driven client downloads', () => {
    const padManifest = {
      schemaVersion: 1 as const,
      product: 'pad',
      updatedAt: '2026-12-24T04:00:00.000Z',
      platforms: {
        macos: {
          version: '0.1.2',
          tag: 'macos-v0.1.2',
          publishedAt: '2026-12-24T04:00:00.000Z',
          prerelease: false as const,
          minimumVersion: 'macOS 14.0+',
          checksumsUrl: 'https://dl.yunle.fun/pad/macos-v0.1.2/SHA256SUMS.txt',
          assets: [{
            id: 'macos-dmg',
            kind: 'dmg' as const,
            arch: 'universal' as const,
            label: '下载 macOS DMG',
            fileName: 'YunPadMac-0.1.2.dmg',
            url: 'https://dl.yunle.fun/pad/macos-v0.1.2/YunPadMac-0.1.2.dmg',
            size: 123456,
            sha256: 'a'.repeat(64),
          }],
        },
        windows: {
          version: '0.2.0',
          tag: 'windows-v0.2.0',
          publishedAt: '2026-12-24T04:00:00.000Z',
          prerelease: false as const,
          checksumsUrl: 'https://dl.yunle.fun/pad/windows-v0.2.0/SHA256SUMS.txt',
          assets: [
            {
              id: 'win-x64',
              kind: 'portable' as const,
              arch: 'x64' as const,
              label: '下载 x64',
              fileName: 'YunPadWin-amd64.exe',
              url: 'https://dl.yunle.fun/pad/windows-v0.2.0/YunPadWin-amd64.exe',
              size: 1000,
              sha256: 'b'.repeat(64),
            },
            {
              id: 'win-arm64',
              kind: 'portable' as const,
              arch: 'arm64' as const,
              label: '下载 ARM64',
              fileName: 'YunPadWin-arm64.exe',
              url: 'https://dl.yunle.fun/pad/windows-v0.2.0/YunPadWin-arm64.exe',
              size: 1100,
              sha256: 'c'.repeat(64),
            },
          ],
        },
      },
    }

    it('activates native downloads from a valid manifest for persisted official apps with { web: false }', () => {
      const pad = makeApp('pad', {
        isOfficial: true,
        websiteUrl: 'https://pad.yunle.fun',
        clients: {
          releasePrefix: 'pad',
          web: false,
          ios: { testFlightUrl: 'https://testflight.apple.com/join/7fDMkuy6' },
        },
      })
      const meta = resolveAppDetailMeta(pad, { releaseManifest: padManifest })
      expect(meta.primaryUrl).toBeNull()
      expect(meta.infoWebsiteUrl).toBe('https://pad.yunle.fun/')
      expect(meta.clients.hasWebClient).toBe(false)
      expect(meta.clients.hasIosClient).toBe(true)
      expect(meta.clients.hasMacosClient).toBe(true)
      expect(meta.clients.macosVersion).toBe('0.1.2')
      expect(meta.clients.macosAssets).toHaveLength(1)
      expect(meta.clients.hasWindowsClient).toBe(true)
      expect(meta.clients.windowsAssets).toHaveLength(2)
      expect(meta.clients.hasNativeClients).toBe(true)
    })

    it('keeps independent platforms in release order even if their version numbers use different scales', () => {
      const pad = makeApp('pad', { isOfficial: true, clients: { releasePrefix: 'pad' } })
      const releaseManifest = {
        ...padManifest,
        platforms: {
          windows: padManifest.platforms.windows,
          macos: { ...padManifest.platforms.macos, publishedAt: '2026-12-24T07:50:00Z' },
        },
      }
      const meta = resolveAppDetailMeta(pad, { releaseManifest })
      expect(meta.releases.map(r => [r.platform, r.version, r.dateLabel])).toEqual([
        ['macos', '0.1.2', '2026-12-24 15:50'],
        ['windows', '0.2.0', '2026-12-24 12:00'],
      ])
      expect(meta.changelogPath).toBeNull()
    })

    it('keeps custom Studio downloads independent of the default channel', () => {
      const app = makeApp('saier', { isOfficial: true })
      const clientOverrides = {
        windows: { installerUrl: 'https://dl.yunle.fun/saier/custom.exe' },
        macos: { dmgUrl: 'https://dl.yunle.fun/saier/custom.dmg' },
      }
      const studioRelease = {
        version: '0.5.5',
        publishedAt: '2026-12-22T14:21:45Z',
        installer: 'https://dl.yunle.fun/saier/studio-v0.5.5/Saier-Studio-windows-x86_64-setup.exe',
        portable: 'https://dl.yunle.fun/saier/studio-v0.5.5/Saier-Studio-windows-x86_64.zip',
        macosDmg: 'https://dl.yunle.fun/saier/studio-v0.5.5/Saier-Native-macos-arm64.dmg',
      }
      const meta = resolveAppDetailMeta(app, { clientOverrides, studioRelease })
      expect(meta.releases).toEqual([])
      expect(meta.clients.windowsInstallerUrl).toBe(clientOverrides.windows.installerUrl)
      expect(meta.clients.windowsPortableUrl).toBeNull()
      expect(meta.clients.macosDmgUrl).toBe(clientOverrides.macos.dmgUrl)
    })

    it('ignores releasePrefix and releaseManifest for non-official apps or mismatched products', () => {
      const nonOfficial = makeApp('pad-clone', {
        ownerLogin: 'YunYouJun',
        isOfficial: false,
        clients: { releasePrefix: 'pad' },
      })
      const meta1 = resolveAppDetailMeta(nonOfficial, { releaseManifest: padManifest })
      expect(meta1.releases).toEqual([])
      expect(meta1.clients.releasePrefix).toBeNull()
      expect(meta1.clients.macosAssets).toEqual([])
      expect(meta1.clients.hasNativeClients).toBe(false)

      const mismatched = makeApp('other', {
        isOfficial: true,
        clients: { releasePrefix: 'other' },
      })
      const meta2 = resolveAppDetailMeta(mismatched, { releaseManifest: padManifest })
      expect(meta2.releases).toEqual([])
      expect(meta2.clients.releasePrefix).toBe('other')
      expect(meta2.clients.macosAssets).toEqual([])
    })

    it('does not resurrect curated fallback platforms once an official record opts into releasePrefix', () => {
      const dbTodo = makeApp('todo', {
        isOfficial: true,
        websiteUrl: 'https://todo.yunle.fun',
        clients: { releasePrefix: 'todo', web: false },
      })
      const meta = resolveAppDetailMeta(dbTodo)
      expect(meta.clients.hasWebClient).toBe(false)
      expect(meta.clients.hasWindowsClient).toBe(false)
      expect(meta.clients.hasMacosClient).toBe(false)
      expect(meta.clients.hasNativeClients).toBe(false)
    })
  })

  describe('formatAppDate', () => {
    it('formats valid timestamps consistently in Asia/Shanghai and returns dash for invalid values', () => {
      expect(formatAppDate(Date.UTC(2026, 11, 7, 0, 0, 0))).toBe('2026年12月7日')
      expect(formatAppDate(1780942778261)).toMatch(/^\d{4}年\d{1,2}月\d{1,2}日$/)
      expect(formatAppDate(undefined)).toBe('—')
      expect(formatAppDate(0)).toBe('—')
      expect(formatAppDate(Number.NaN)).toBe('—')
    })
  })
})
