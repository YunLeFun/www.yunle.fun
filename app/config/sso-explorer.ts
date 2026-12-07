import type { SsoExplorerApp } from '~/types/app-explorer'
import { appIcons } from './app-icons'

export interface PublicAuthClient {
  clientId: string
  appId: string
  name: string
  applicationType: 'web' | 'native'
  origins: readonly string[]
}

/**
 * YunLeFun/icons 应用素材目录（assets/catalog/app-assets.json）选定图标的固定 COS 前缀。
 * 展示层只允许本地图标、应用自身域名，或这一受控目录下的版本化原图。
 */
export const catalogAppIconBase = 'https://yunlefun-cos-1253292018.cos.ap-shanghai.myqcloud.com/desktop/app-icons/'

/**
 * Canonical first-party OAuth 2.1 clients aligned with `https://auth.yunle.fun/v1/auth/clients`.
 */
export const firstPartyAuthClients: readonly PublicAuthClient[] = [
  { clientId: 'todo-web', appId: 'todo', name: '云待办', applicationType: 'web', origins: ['https://todo.yunle.fun'] },
  { clientId: 'cms-web', appId: 'cms', name: '云栈', applicationType: 'web', origins: ['https://cms.yunle.fun'] },
  { clientId: 'drive-web', appId: 'drive', name: '云乐盘', applicationType: 'web', origins: ['https://drive.yunle.fun'] },
  { clientId: 'dayun-kicker-web', appId: 'dayun-kicker', name: '暴力电驴', applicationType: 'web', origins: ['https://dayun-kicker.yunle.fun'] },
  { clientId: 'ai-sfc-web', appId: 'ai-sfc', name: 'AI 春联', applicationType: 'web', origins: ['https://ai-sfc.yunle.fun'] },
  { clientId: 'home-web', appId: 'home', name: '云之彼端', applicationType: 'web', origins: ['https://home.yunle.fun'] },
  { clientId: 'wenta-web', appId: 'wenta', name: '问 TA', applicationType: 'web', origins: ['https://wenta.yunle.fun'] },
  { clientId: 'play-web', appId: 'play', name: '云乐坊间', applicationType: 'web', origins: ['https://play.yunle.fun'] },
  { clientId: 'smap-web', appId: 'smap', name: 'SMAP 星际导航', applicationType: 'web', origins: ['https://smap.yunle.fun'] },
  { clientId: 'fc-web', appId: 'fc', name: '怀旧游戏机', applicationType: 'web', origins: ['https://fc.elpsy.cn', 'https://fc.yunle.fun'] },
  { clientId: 'support-web', appId: 'support', name: '云乐坊支持中心', applicationType: 'web', origins: ['https://support.yunle.fun'] },
  { clientId: 'everything-generator-web', appId: 'everything-generator', name: '万物生成器', applicationType: 'web', origins: ['https://dao.yunle.fun'] },
  { clientId: 'cook-web', appId: 'cook', name: '云食册', applicationType: 'web', origins: ['https://cook.yunle.fun', 'https://cook.yunyoujun.cn'] },
  { clientId: 'advjs-studio-web', appId: 'advjs-studio', name: 'ADV.JS Studio', applicationType: 'web', origins: ['https://advjs.yunle.fun', 'https://studio.advjs.org'] },
  { clientId: 'web-resume-web', appId: 'web-resume', name: 'Web Resume', applicationType: 'web', origins: ['https://resume.yunle.fun'] },
  { clientId: 'saier-web', appId: 'saier', name: '云绘 Saier', applicationType: 'web', origins: ['https://saier.yunle.fun'] },
  { clientId: 'life-ios', appId: 'life', name: '云生 iOS', applicationType: 'native', origins: [] },
  { clientId: 'cook-ios', appId: 'cook', name: '云食册 iOS', applicationType: 'native', origins: [] },
  { clientId: 'cook-android', appId: 'cook', name: '云食册 Android', applicationType: 'native', origins: [] },
  { clientId: 'todo-ios', appId: 'todo', name: '云待办 iOS', applicationType: 'native', origins: [] },
  { clientId: 'todo-android', appId: 'todo', name: '云待办 Android', applicationType: 'native', origins: [] },
]

interface SsoPresentation {
  name?: string
  description: string
  fallbackMark: string
  accent: string
  logoUrl?: string
  detailSlug?: string
  position: SsoExplorerApp['position']
}

const presentationByAppId: Record<string, SsoPresentation> = {
  'saier': {
    description: '在线绘画、云端工程与协作房间',
    fallbackMark: '绘',
    accent: 'var(--ylf-dopa-blue)',
    detailSlug: 'saier',
    logoUrl: `${catalogAppIconBase}v1/pixi-painter.webp`,
    position: { x: 50, y: 91 },
  },
  'cms': {
    name: '云栈',
    description: '面向 Valaxy、VitePress 与 Git 内容站点的轻量内容工作台',
    fallbackMark: '栈',
    accent: 'var(--ylf-dopa-blue)',
    logoUrl: 'https://cms.yunle.fun/icon.svg',
    position: { x: 24, y: 18 },
  },
  'drive': {
    description: '集中管理和安全复用云端媒体资源',
    fallbackMark: '盘',
    accent: 'var(--ylf-dopa-cyan)',
    logoUrl: import.meta.dev ? appIcons.drive : 'https://drive.yunle.fun/drive-app-icon.svg',
    position: { x: 14, y: 39 },
  },
  'dayun-kicker': {
    description: '暴力电驴 · 足球小游戏',
    fallbackMark: '球',
    accent: 'var(--ylf-dopa-green)',
    logoUrl: `${catalogAppIconBase}v1/dayun-kicker.webp`,
    position: { x: 14, y: 63 },
  },
  'ai-sfc': {
    description: 'AI 春联生成',
    fallbackMark: '春',
    accent: 'var(--ylf-dopa-rose)',
    detailSlug: 'ai-sfc',
    logoUrl: `${catalogAppIconBase}v1/ai-sfc.webp`,
    position: { x: 24, y: 83 },
  },
  'home': {
    description: '可编辑的云端智能家园',
    fallbackMark: '家',
    accent: '#687b67',
    logoUrl: '/app-icons/home-brand-mark.svg',
    position: { x: 76, y: 18 },
  },
  'wenta': {
    description: '把值得聊一聊的问题认真聊一遍',
    fallbackMark: '问',
    accent: 'var(--ylf-dopa-violet)',
    logoUrl: 'https://wenta.yunle.fun/favicon.svg',
    position: { x: 86, y: 39 },
  },
  'play': {
    description: '汇聚云乐坊小游戏的轻量游戏大厅',
    fallbackMark: '玩',
    accent: 'var(--ylf-dopa-pink)',
    logoUrl: 'https://play.yunle.fun/favicon.svg',
    position: { x: 86, y: 63 },
  },
  'smap': {
    description: '规划星际路线与模拟导航行程',
    fallbackMark: '图',
    accent: 'var(--ylf-dopa-cyan)',
    logoUrl: 'https://smap.yunle.fun/smap-mark.svg',
    position: { x: 50, y: 9 },
  },
  'fc': {
    description: '在浏览器中重温经典红白机游戏',
    fallbackMark: '游',
    accent: 'var(--ylf-dopa-orange)',
    logoUrl: 'https://fc.yunle.fun/fc-mark.svg',
    position: { x: 50, y: 29 },
  },
  'support': {
    description: '统一处理反馈、工单与帮助内容',
    fallbackMark: '助',
    accent: 'var(--ylf-dopa-orange)',
    logoUrl: 'https://support.yunle.fun/favicon.svg',
    position: { x: 76, y: 83 },
  },
  'everything-generator': {
    description: '汇集实用、有趣又便于分享的在线生成器',
    fallbackMark: '万',
    accent: 'var(--ylf-dopa-violet)',
    logoUrl: `${catalogAppIconBase}v2/everything-generator.webp`,
    position: { x: 50, y: 71 },
  },
  'cook': {
    name: '云食册',
    description: '食用手册 · 收藏菜谱、记录烹饪灵感与日常饮食',
    fallbackMark: '食',
    accent: 'var(--ylf-dopa-amber)',
    logoUrl: 'https://cook.yunle.fun/brand/cook-app-icon.svg',
    detailSlug: 'cook',
    position: { x: 24, y: 50 },
  },
  'advjs-studio': {
    description: '用 AI 辅助创作视觉小说与互动叙事',
    fallbackMark: 'ADV',
    accent: 'var(--ylf-dopa-violet)',
    logoUrl: 'https://studio.advjs.org/favicon.ico',
    position: { x: 76, y: 50 },
  },
  'web-resume': {
    description: '编辑、预览与导出结构化简历',
    fallbackMark: 'CV',
    accent: 'var(--ylf-dopa-blue)',
    logoUrl: `${catalogAppIconBase}v2/web-resume.webp`,
    position: { x: 14, y: 8 },
  },
  'todo': {
    name: '云待办',
    description: '简洁、离线优先的跨端待办工作台',
    fallbackMark: '待',
    accent: 'var(--ylf-dopa-blue)',
    logoUrl: import.meta.dev ? appIcons.todo : 'https://todo.yunle.fun/todo-app-icon.svg',
    detailSlug: 'todo',
    position: { x: 86, y: 8 },
  },
}

/** 内部控制台、站内设置与未单独开放发现页的客户端，不列入公开 Web 发现网格。 */
const nonDiscoverableSsoClientIds = new Set([
  'admin-web',
  'apps-native',
  'apps-web',
  'contact-settings',
  'security-settings',
  'studio-web',
  'todo-auth-web',
  'www-web',
])

const discoverableAppOrderIndex = new Map(
  Object.keys(presentationByAppId).map((appId, index) => [appId, index]),
)

function resolvePrimaryOrigin(origins: readonly string[], logoUrl: string | undefined): string | null {
  if (!origins.length)
    return null
  if (logoUrl && logoUrl.startsWith('https://')) {
    try {
      const iconOrigin = new URL(logoUrl).origin
      const matched = origins.find(origin => origin === iconOrigin)
      if (matched)
        return matched
    }
    catch {}
  }
  return origins[0] ?? null
}

export function buildSsoExplorerApps(clients: readonly PublicAuthClient[]): SsoExplorerApp[] {
  const seenAppIds = new Set<string>()
  return clients.flatMap((client) => {
    if (client.applicationType !== 'web')
      return []
    if (nonDiscoverableSsoClientIds.has(client.clientId))
      return []
    if (seenAppIds.has(client.appId))
      return []

    const presentation = presentationByAppId[client.appId]
    const origin = resolvePrimaryOrigin(client.origins, presentation?.logoUrl)
    if (!origin)
      return []
    if (!presentation)
      throw new Error(`Active Web OAuth client "${client.clientId}" is missing explorer presentation metadata`)

    seenAppIds.add(client.appId)
    const logoUrl = presentation.logoUrl ?? `${origin}/favicon.svg`

    return [{
      clientId: client.clientId,
      appId: client.appId,
      name: presentation.name ?? client.name,
      origin,
      description: presentation.description,
      logoUrl,
      fallbackMark: presentation.fallbackMark,
      accent: presentation.accent,
      detailSlug: presentation.detailSlug,
      position: presentation.position,
    }]
  }).sort((left, right) =>
    (discoverableAppOrderIndex.get(left.appId) ?? Number.MAX_SAFE_INTEGER)
    - (discoverableAppOrderIndex.get(right.appId) ?? Number.MAX_SAFE_INTEGER),
  )
}

export const ssoExplorerApps = buildSsoExplorerApps(firstPartyAuthClients)

const ssoExplorerSlugs = new Set(
  ssoExplorerApps.flatMap(app =>
    app.detailSlug && app.detailSlug !== app.appId
      ? [app.appId, app.detailSlug]
      : [app.appId],
  ),
)

export function isSsoExplorerAppSlug(slug: string) {
  return ssoExplorerSlugs.has(slug)
}
