import { describe, expect, it } from 'vitest'
import {
  buildSsoExplorerApps,
  catalogAppIconBase,
  isSsoExplorerAppSlug,
  resolveSsoClientPresentation,
  ssoExplorerApps,
} from '../../app/config/sso-explorer'
import { productionRegistry } from '../../packages/authorization-core/src/registry'
import { parseClientRegistrySnapshot } from '../../packages/authorization-core/src/registry-schema'
import todoAuthClient from '../../specs/sso-client-registry-platform/changes/2026-11-30-todo-auth-web.production.client.json'

describe('sso explorer configuration', () => {
  it('derives only active Web SSO clients from the authorization registry', () => {
    const nonDiscoverableClients = new Set(['admin-web', 'advjs-studio-ios', 'cms-ios', 'cook-mobile', 'life-ios', 'studio-web', 'todo-auth-web'])
    const expectedAppIds = productionRegistry.clients
      .filter(client => client.status === 'active')
      .filter(client => !nonDiscoverableClients.has(client.clientId))
      .filter(client => client.adapters.some(adapter => adapter.kind === 'web-sso'))
      .map(client => client.appId)

    expect(ssoExplorerApps.map(app => app.appId).toSorted()).toEqual(expectedAppIds.toSorted())
    expect(ssoExplorerApps.some(app => app.appId === 'admin')).toBe(false)
    expect(ssoExplorerApps.every(app => app.origin.startsWith('https://'))).toBe(true)
    expect(ssoExplorerApps.every(app =>
      app.logoUrl.startsWith('/')
      || app.logoUrl.startsWith(catalogAppIconBase)
      || new URL(app.logoUrl).origin === app.origin,
    )).toBe(true)
    expect(ssoExplorerApps.find(app => app.appId === 'cms')?.logoUrl)
      .toBe('https://cms.yunle.fun/icon.svg')
    expect(ssoExplorerApps.find(app => app.appId === 'cms'))
      .toMatchObject({ name: '云栈', fallbackMark: '栈' })
    expect(ssoExplorerApps.find(app => app.appId === 'drive')?.logoUrl)
      .toContain('drive-app-icon')
    expect(ssoExplorerApps.find(app => app.appId === 'drive')?.name)
      .toBe('云乐盘')
    expect(ssoExplorerApps.find(app => app.appId === 'saier')).toMatchObject({
      name: '云绘 Saier',
      description: '在线绘画、云端工程与协作房间',
      logoUrl: `${catalogAppIconBase}v1/pixi-painter.webp`,
    })
    expect(ssoExplorerApps.find(app => app.appId === 'dayun-kicker')?.name)
      .toBe('暴力电驴')
    expect(ssoExplorerApps.find(app => app.appId === 'home')).toMatchObject({
      name: '云之彼端',
      description: '可编辑的云端智能家园',
      logoUrl: '/app-icons/home-brand-mark.svg',
      accent: '#687b67',
    })
    expect(ssoExplorerApps.find(app => app.appId === 'smap')).toMatchObject({
      name: 'SMAP 星际导航',
      description: '规划星际路线与模拟导航行程',
      logoUrl: 'https://smap.yunle.fun/smap-mark.svg',
    })
    expect(ssoExplorerApps.find(app => app.appId === 'fc')).toMatchObject({
      name: '怀旧游戏机',
      description: '在浏览器中重温经典红白机游戏',
      logoUrl: 'https://fc.yunle.fun/fc-mark.svg',
    })
  })

  it('maps public explorer slugs without treating unrelated apps as SSO clients', () => {
    expect(isSsoExplorerAppSlug('ai-sfc')).toBe(true)
    expect(isSsoExplorerAppSlug('valaxy')).toBe(false)
    expect(isSsoExplorerAppSlug('play')).toBe(true)
    expect(isSsoExplorerAppSlug('saier')).toBe(true)
    expect(isSsoExplorerAppSlug('smap')).toBe(true)
    expect(isSsoExplorerAppSlug('support')).toBe(true)
    expect(isSsoExplorerAppSlug('fc')).toBe(true)
  })

  it('resolves the Todo bridge for login while keeping it out of the app directory', () => {
    const registry = parseClientRegistrySnapshot({
      ...productionRegistry,
      clients: [...productionRegistry.clients.filter(client => client.clientId !== todoAuthClient.clientId), todoAuthClient],
    }, { environment: 'production' })
    expect(buildSsoExplorerApps(registry).some(app => app.clientId === todoAuthClient.clientId)).toBe(false)
    expect(resolveSsoClientPresentation(todoAuthClient.clientId, 'https://auth.yunle.fun/bridge/return', [registry]))
      .toMatchObject({ appId: 'todo-auth', verified: true })
  })

  it('accepts Life iOS registration without listing its callback host as a Web app', () => {
    const nextRegistry = {
      ...productionRegistry,
      clients: [
        ...productionRegistry.clients.filter(client => client.clientId !== 'life-ios'),
        {
          clientId: 'life-ios',
          appId: 'life',
          displayName: '云生',
          iconUrl: 'https://life.yunle.fun/favicon.png',
          status: 'active' as const,
          adapters: [{
            kind: 'web-sso' as const,
            consent: 'explicit' as const,
            allowedScopes: ['identity:bootstrap'],
            origins: ['https://life.yunle.fun'],
            redirectUris: ['https://life.yunle.fun/auth/callback'],
          }],
        },
      ],
    }

    expect(buildSsoExplorerApps(nextRegistry).some(app => app.appId === 'life')).toBe(false)
    expect(buildSsoExplorerApps(nextRegistry)).toEqual(ssoExplorerApps)
  })

  it('accepts ADV.JS Studio iOS registration without duplicating the Studio Web app', () => {
    const nextRegistry = {
      ...productionRegistry,
      clients: [
        ...productionRegistry.clients.filter(client => client.clientId !== 'advjs-studio-ios'),
        {
          clientId: 'advjs-studio-ios',
          appId: 'advjs-studio',
          displayName: 'ADV.JS Studio',
          iconUrl: 'https://studio.advjs.org/favicon.png',
          status: 'active' as const,
          adapters: [{
            kind: 'web-sso' as const,
            consent: 'explicit' as const,
            allowedScopes: ['identity:bootstrap'],
            origins: ['https://studio.advjs.org'],
            redirectUris: ['https://studio.advjs.org/auth/callback'],
          }],
        },
      ],
    }

    expect(buildSsoExplorerApps(nextRegistry).filter(app => app.appId === 'advjs-studio')
      .map(app => app.clientId)).toEqual(['advjs-studio-web'])
    expect(buildSsoExplorerApps(nextRegistry)).toEqual(ssoExplorerApps)
  })

  it('keeps 云栈 iOS available for consent without adding a second explorer entry', () => {
    const callback = 'https://cms.yunle.fun/ios-auth/callback'
    const nextRegistry = {
      ...productionRegistry,
      clients: productionRegistry.clients.map(client => client.clientId === 'cms-ios'
        ? {
            ...client,
            iconUrl: 'https://cms.yunle.fun/icon.svg',
            adapters: [
              ...client.adapters.filter(adapter => adapter.kind !== 'web-sso'),
              {
                kind: 'web-sso' as const,
                consent: 'explicit' as const,
                allowedScopes: ['identity:bootstrap'],
                origins: ['https://cms.yunle.fun'],
                redirectUris: [callback],
              },
            ],
          }
        : client),
    }

    expect(buildSsoExplorerApps(nextRegistry).filter(app => app.appId === 'cms').map(app => app.clientId))
      .toEqual(['cms-web'])
    expect(resolveSsoClientPresentation('cms-ios', callback, [nextRegistry]))
      .toMatchObject({ appId: 'cms', verified: true })
  })

  it('prepares ADV.JS Studio presentation before activating its Web SSO client', () => {
    const nextRegistry = {
      ...productionRegistry,
      clients: [
        ...productionRegistry.clients.filter(client => client.clientId !== 'advjs-studio-web'),
        {
          clientId: 'advjs-studio-web',
          appId: 'advjs-studio',
          displayName: 'ADV.JS Studio',
          iconUrl: 'https://studio.advjs.org/favicon.ico',
          status: 'active' as const,
          adapters: [{
            kind: 'web-sso' as const,
            consent: 'trusted' as const,
            allowedScopes: ['identity:bootstrap'],
            origins: ['https://studio.advjs.org'],
            redirectUris: ['https://studio.advjs.org/'],
          }],
        },
      ],
    }

    expect(buildSsoExplorerApps(nextRegistry).find(app => app.appId === 'advjs-studio'))
      .toMatchObject({
        clientId: 'advjs-studio-web',
        name: 'ADV.JS Studio',
        description: '用 AI 辅助创作视觉小说与互动叙事',
        origin: 'https://studio.advjs.org',
        logoUrl: 'https://studio.advjs.org/favicon.ico',
      })
  })

  it('prepares explorer presentation before activating a new Web SSO client', () => {
    const nextRegistry = {
      ...productionRegistry,
      clients: [
        ...productionRegistry.clients,
        {
          clientId: 'everything-generator-web',
          appId: 'everything-generator',
          displayName: '万物生成器',
          iconUrl: 'https://dao.yunle.fun/favicon.ico',
          status: 'active' as const,
          adapters: [{
            kind: 'web-sso' as const,
            consent: 'trusted' as const,
            allowedScopes: ['identity:bootstrap'],
            origins: ['https://dao.yunle.fun'],
            redirectUris: ['https://dao.yunle.fun/'],
          }],
        },
      ],
    }

    expect(buildSsoExplorerApps(nextRegistry).find(app => app.appId === 'everything-generator'))
      .toMatchObject({
        clientId: 'everything-generator-web',
        name: '万物生成器',
        origin: 'https://dao.yunle.fun',
        logoUrl: `${catalogAppIconBase}v2/everything-generator.webp`,
      })
  })

  it('prepares Web Resume presentation before activating its Web SSO client', () => {
    const nextRegistry = {
      ...productionRegistry,
      clients: [
        ...productionRegistry.clients,
        {
          clientId: 'web-resume-web',
          appId: 'web-resume',
          displayName: 'Web Resume',
          iconUrl: 'https://resume.yunle.fun/img/icons/web-resume-mark.svg',
          status: 'active' as const,
          adapters: [{
            kind: 'web-sso' as const,
            consent: 'trusted' as const,
            allowedScopes: ['identity:bootstrap'],
            origins: ['https://resume.yunle.fun'],
            redirectUris: ['https://resume.yunle.fun/user'],
          }],
        },
      ],
    }

    expect(buildSsoExplorerApps(nextRegistry).find(app => app.appId === 'web-resume'))
      .toMatchObject({
        clientId: 'web-resume-web',
        name: 'Web Resume',
        description: '编辑、预览与导出结构化简历',
        origin: 'https://resume.yunle.fun',
        logoUrl: `${catalogAppIconBase}v2/web-resume.webp`,
      })
  })

  it('shows one Web app when a native companion client shares the same app ID', () => {
    const cookClients = [
      {
        clientId: 'cook-mobile',
        appId: 'cook',
        displayName: '食用手册',
        iconUrl: 'https://cook.yunle.fun/pwa-512x512.png',
        status: 'active' as const,
        adapters: [{
          kind: 'web-sso' as const,
          consent: 'explicit' as const,
          allowedScopes: ['identity:bootstrap'],
          origins: ['https://cook.yunyoujun.cn'],
          redirectUris: ['https://cook.yunyoujun.cn/auth/callback?platform=native'],
        }],
      },
      {
        clientId: 'cook-web',
        appId: 'cook',
        displayName: '食用手册',
        iconUrl: 'https://cook.yunle.fun/pwa-512x512.png',
        status: 'active' as const,
        adapters: [{
          kind: 'web-sso' as const,
          consent: 'trusted' as const,
          allowedScopes: ['identity:bootstrap'],
          origins: ['https://cook.yunyoujun.cn'],
          redirectUris: ['https://cook.yunyoujun.cn/auth/callback'],
        }],
      },
    ]
    const nextRegistry = {
      ...productionRegistry,
      // Keep the fixture independent from the currently published Registry.
      // Once Cook is present in production, blindly appending the pair would
      // test duplicate fixture data instead of native companion filtering.
      clients: [
        ...productionRegistry.clients.filter(client => client.appId !== 'cook'),
        ...cookClients,
      ],
    }

    expect(buildSsoExplorerApps(nextRegistry).filter(app => app.appId === 'cook'))
      .toEqual([
        expect.objectContaining({
          clientId: 'cook-web',
          name: '食用手册',
          origin: 'https://cook.yunyoujun.cn',
        }),
      ])
  })
})
