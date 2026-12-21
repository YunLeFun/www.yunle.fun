import { describe, expect, it } from 'vitest'
import {
  buildSsoExplorerApps,
  catalogAppIconBase,
  firstPartyAuthClients,
  isSsoExplorerAppSlug,
  ssoExplorerApps,
} from '../../app/config/sso-explorer'

describe('sso explorer configuration', () => {
  it('derives discoverable Web OAuth apps from the unified auth client list', () => {
    const expectedAppIds = firstPartyAuthClients
      .filter(client => client.applicationType === 'web')
      .map(client => client.appId)

    expect(ssoExplorerApps.map(app => app.appId).toSorted()).toEqual(expectedAppIds.toSorted())
    expect(ssoExplorerApps.some(app => app.appId === 'admin')).toBe(false)
    expect(ssoExplorerApps.every(app => app.origin.startsWith('https://'))).toBe(true)
    expect(ssoExplorerApps.every(app =>
      app.logoUrl.startsWith('/')
      || app.logoUrl.startsWith(catalogAppIconBase)
      || new URL(app.logoUrl).origin === app.origin,
    )).toBe(true)
    expect(ssoExplorerApps.find(app => app.appId === 'wenta')?.logoUrl)
      .toBe('https://wenta.yunle.fun/brand/wenta-app-icon.svg')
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
      origin: 'https://fc.yunle.fun',
    })
    expect(ssoExplorerApps.find(app => app.appId === 'cook')).toMatchObject({
      name: '云食册',
      detailSlug: 'cook',
      origin: 'https://cook.yunle.fun',
    })
    expect(ssoExplorerApps.find(app => app.appId === 'todo')).toMatchObject({
      name: '云待办',
      detailSlug: 'todo',
      origin: 'https://todo.yunle.fun',
    })
  })

  it('maps public explorer slugs without treating unrelated apps as SSO clients', () => {
    expect(isSsoExplorerAppSlug('ai-sfc')).toBe(true)
    expect(isSsoExplorerAppSlug('valaxy')).toBe(false)
    expect(isSsoExplorerAppSlug('play')).toBe(true)
    expect(isSsoExplorerAppSlug('saier')).toBe(true)
    expect(isSsoExplorerAppSlug('cook')).toBe(true)
    expect(isSsoExplorerAppSlug('todo')).toBe(true)
    expect(isSsoExplorerAppSlug('smap')).toBe(true)
    expect(isSsoExplorerAppSlug('support')).toBe(true)
    expect(isSsoExplorerAppSlug('fc')).toBe(true)
  })

  it('keeps internal/admin clients out of the public explorer directory', () => {
    const apps = buildSsoExplorerApps([
      ...firstPartyAuthClients,
      {
        clientId: 'admin-web',
        appId: 'admin',
        name: '云乐坊管理后台',
        applicationType: 'web',
        origins: ['https://admin.yunle.fun'],
      },
      {
        clientId: 'contact-settings',
        appId: 'contact-settings',
        name: '云乐坊账号设置',
        applicationType: 'web',
        origins: ['https://auth.yunle.fun'],
      },
    ])
    expect(apps).toEqual(ssoExplorerApps)
  })

  it('keeps native companion clients out of the public Web explorer grid and deduplicates by appId', () => {
    const apps = buildSsoExplorerApps([
      ...firstPartyAuthClients,
      {
        clientId: 'cook-mobile',
        appId: 'cook',
        name: '食用手册',
        applicationType: 'web',
        origins: ['https://cook.yunyoujun.cn'],
      },
      {
        clientId: 'advjs-studio-ios',
        appId: 'advjs-studio',
        name: 'ADV.JS Studio iOS',
        applicationType: 'native',
        origins: [],
      },
    ])

    expect(apps.filter(app => app.appId === 'cook')).toEqual([
      expect.objectContaining({
        clientId: 'cook-web',
        name: '云食册',
        origin: 'https://cook.yunle.fun',
      }),
    ])
    expect(apps.filter(app => app.appId === 'advjs-studio').map(app => app.clientId)).toEqual(['advjs-studio-web'])
  })

  it('prefers the origin matching the logoUrl host when multiple origins exist', () => {
    const apps = buildSsoExplorerApps([
      {
        clientId: 'advjs-studio-web',
        appId: 'advjs-studio',
        name: 'ADV.JS Studio',
        applicationType: 'web',
        origins: ['https://advjs.yunle.fun', 'https://studio.advjs.org'],
      },
    ])

    expect(apps).toEqual([
      expect.objectContaining({
        clientId: 'advjs-studio-web',
        name: 'ADV.JS Studio',
        origin: 'https://studio.advjs.org',
        logoUrl: 'https://studio.advjs.org/brand/advjs-studio-app-icon.svg',
      }),
    ])
  })
})
