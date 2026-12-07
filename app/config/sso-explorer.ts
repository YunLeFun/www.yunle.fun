import type { ClientRegistrySnapshot } from '../../packages/authorization-core/src/registry-types'
import type { SsoExplorerApp } from '~/types/app-explorer'
import { registry as developmentRegistryJson } from '../../packages/authorization-core/src/generated/development-registry.json'
import { registry as productionRegistryJson } from '../../packages/authorization-core/src/generated/production-registry.json'
import { appIcons } from './app-icons'

// The signed release envelope contains operator identifiers and is server-only.
// Import the registry field directly so Vite excludes that envelope from client assets.
const productionRegistry = productionRegistryJson as ClientRegistrySnapshot

/**
 * YunLeFun/icons 应用素材目录（assets/catalog/app-assets.json）选定图标的固定 COS 前缀。
 * 展示层只允许本地图标、应用自身域名，或这一受控目录下的版本化原图。
 */
export const catalogAppIconBase = 'https://yunlefun-cos-1253292018.cos.ap-shanghai.myqcloud.com/desktop/app-icons/'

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
    // 使用 YunLeFun/icons 应用素材目录（assets/catalog/app-assets.json，slug: pixi-painter）
    // 选定的「画笔与彩虹笔触」原图。saier.yunle.fun 的 favicon-brush-v1.svg 只是标签页用的
    // 小尺寸简化伴随图，不能代替应用图标；签名注册表仍指向旧的 /favicon.svg。
    logoUrl: `${catalogAppIconBase}v1/pixi-painter.webp`,
    position: { x: 50, y: 91 },
  },
  'cms': {
    name: '云栈',
    description: '面向 Valaxy、VitePress 与 Git 内容站点的轻量内容工作台',
    fallbackMark: '栈',
    accent: 'var(--ylf-dopa-blue)',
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
    // 素材目录（YunLeFun/icons assets/catalog/app-assets.json）选定的正式应用图标。
    logoUrl: `${catalogAppIconBase}v1/dayun-kicker.webp`,
    position: { x: 14, y: 63 },
  },
  'ai-sfc': {
    description: 'AI 春联生成',
    fallbackMark: '春',
    accent: 'var(--ylf-dopa-rose)',
    detailSlug: 'ai-sfc',
    // 素材目录（YunLeFun/icons assets/catalog/app-assets.json）选定的正式应用图标。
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
    position: { x: 86, y: 39 },
  },
  'play': {
    description: '汇聚云乐坊小游戏的轻量游戏大厅',
    fallbackMark: '玩',
    accent: 'var(--ylf-dopa-pink)',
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
    position: { x: 76, y: 83 },
  },
  'everything-generator': {
    description: '汇集实用、有趣又便于分享的在线生成器',
    fallbackMark: '万',
    accent: 'var(--ylf-dopa-violet)',
    // 素材目录（YunLeFun/icons assets/catalog/app-assets.json）选定的正式应用图标。
    logoUrl: `${catalogAppIconBase}v2/everything-generator.webp`,
    position: { x: 50, y: 71 },
  },
  'cook': {
    name: '云食册',
    description: '食用手册 · 收藏菜谱、记录烹饪灵感与日常饮食',
    fallbackMark: '食',
    accent: 'var(--ylf-dopa-amber)',
    detailSlug: 'cook',
    position: { x: 24, y: 50 },
  },
  'advjs-studio': {
    description: '用 AI 辅助创作视觉小说与互动叙事',
    fallbackMark: 'ADV',
    accent: 'var(--ylf-dopa-violet)',
    position: { x: 76, y: 50 },
  },
  'web-resume': {
    description: '编辑、预览与导出结构化简历',
    fallbackMark: 'CV',
    accent: 'var(--ylf-dopa-blue)',
    // 素材目录（YunLeFun/icons assets/catalog/app-assets.json）选定的正式应用图标。
    logoUrl: `${catalogAppIconBase}v2/web-resume.webp`,
    position: { x: 14, y: 8 },
  },
}

/** 安全控制面与原生伴生客户端可参与 SSO，但不单独展示为公开 Web 应用。 */
const nonDiscoverableSsoClientIds = new Set(['admin-web', 'advjs-studio-ios', 'cms-ios', 'cook-mobile', 'life-ios', 'studio-web', 'todo-auth-web'])
const discoverableAppOrderIndex = new Map(
  Object.keys(presentationByAppId).map((appId, index) => [appId, index]),
)

function getWebSsoOrigin(client: (typeof productionRegistry.clients)[number]) {
  const adapter = client.adapters.find(candidate => candidate.kind === 'web-sso')
  if (!adapter || !('origins' in adapter) || !adapter.origins)
    return null

  if ('iconUrl' in client && client.iconUrl) {
    const iconOrigin = new URL(client.iconUrl).origin
    const clientOwnedOrigin = adapter.origins.find(origin => origin === iconOrigin)
    if (clientOwnedOrigin)
      return clientOwnedOrigin
  }

  return adapter.origins[0] ?? null
}

export function buildSsoExplorerApps(registry: typeof productionRegistry): SsoExplorerApp[] {
  return registry.clients.flatMap((client) => {
    if (client.status !== 'active')
      return []
    if (nonDiscoverableSsoClientIds.has(client.clientId))
      return []

    const origin = getWebSsoOrigin(client)
    const iconUrl = 'iconUrl' in client ? client.iconUrl : null
    const presentation = presentationByAppId[client.appId]
    if (!origin)
      return []
    if (!iconUrl || !presentation)
      throw new Error(`Active Web SSO client "${client.clientId}" is missing explorer presentation metadata`)

    return [{
      clientId: client.clientId,
      appId: client.appId,
      // Product branding can advance ahead of a signed SSO client's label.
      name: presentation.name ?? client.displayName,
      origin,
      description: presentation.description,
      logoUrl: presentation.logoUrl ?? iconUrl,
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

export const ssoExplorerApps = buildSsoExplorerApps(productionRegistry)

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

export interface SsoClientPresentation {
  clientId: string
  appId: string
  name: string
  logoUrl: string | null
  fallbackMark: string
  accent: string
  /** redirect_uri 与注册表中该客户端的回调地址完全一致（与 sso-ticket 的校验口径相同） */
  verified: boolean
}

/**
 * 登录页 / SSO 确认页展示「正在登录哪个应用」。
 *
 * 只用于展示：签发仍由 sso-ticket 按签名注册表校验。未注册的 client_id 返回 null，
 * 回调地址不匹配时仍返回应用信息但 verified=false，界面据此提示用户核对来源。
 * 本地开发额外认可开发注册表里的 *.yunle.localhost 回调。
 */
export function resolveSsoClientPresentation(
  clientId: string,
  redirectUri: string,
  registries: readonly ClientRegistrySnapshot[] = import.meta.dev
    ? [productionRegistry, developmentRegistryJson as ClientRegistrySnapshot]
    : [productionRegistry],
): SsoClientPresentation | null {
  const matches = registries.flatMap(registry =>
    registry.clients.filter(client => client.clientId === clientId && client.status === 'active'),
  )
  const client = matches[0]
  if (!client)
    return null

  const verified = matches.some(candidate => candidate.adapters.some(adapter =>
    adapter.kind === 'web-sso' && (adapter.redirectUris ?? []).includes(redirectUri),
  ))
  const presentation = presentationByAppId[client.appId] as SsoPresentation | undefined
  const iconUrl = 'iconUrl' in client && client.iconUrl ? client.iconUrl : null
  const name = presentation?.name ?? client.displayName

  return {
    clientId: client.clientId,
    appId: client.appId,
    name,
    logoUrl: presentation?.logoUrl ?? iconUrl,
    fallbackMark: presentation?.fallbackMark ?? (Array.from(name)[0] ?? '云'),
    accent: presentation?.accent ?? 'var(--ylf-sso-accent)',
    verified,
  }
}
