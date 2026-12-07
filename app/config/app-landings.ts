import type { AppClientDownloads, AppRecord } from '~/types/app'

export interface AppLandingHighlight {
  icon: string
  title: string
  description: string
}

export interface AppLandingGuideItem {
  title: string
  summary: string
  steps?: string[]
}

export interface AppLandingConfig {
  slug: string
  tagline: string
  eyebrowTag?: string
  accent: string
  fallbackRecord: AppRecord
  clients?: AppClientDownloads
  docsUrl?: string
  highlights: AppLandingHighlight[]
  guides: AppLandingGuideItem[]
  customShowcase?: 'todo-multiplatform'
}

const TODO_LANDING_CREATED_AT = 1796083200000
const TODO_LANDING_UPDATED_AT = 1796601600000

const APP_LANDINGS: Record<string, AppLandingConfig> = {
  todo: {
    slug: 'todo',
    tagline: '简洁、离线优先的跨端待办工作台',
    eyebrowTag: '多端原生 + 开源自建',
    accent: '#2563eb',
    docsUrl: 'https://docs.yunle.fun/apps/todo',
    clients: {
      ios: {
        minimumVersion: 'iOS 17 / iPadOS 17+',
      },
      android: {
        minimumVersion: 'Android 8.0+',
      },
      githubReleasesUrl: 'https://github.com/YunLeFun/todo/releases',
    },
    fallbackRecord: {
      _id: 'official-todo',
      marketShortName: 'todo',
      ownerLogin: 'YunYouJun',
      developerName: '云乐坊',
      name: '云待办',
      slug: 'todo',
      description: '简洁、离线优先的跨端待办工作台，支持我的一天、重复任务、原生桌面小组件、微软 To Do 一键导入与自建部署。',
      githubRepo: 'YunLeFun/todo',
      websiteUrl: 'https://todo.yunle.fun',
      supportUrl: 'https://docs.yunle.fun/apps/todo',
      privacyPolicyUrl: 'https://www.yunle.fun/docs/privacy-policy',
      logo: 'https://todo.yunle.fun/todo-app-icon.svg',
      emoji: '✅',
      themeColor: '#2563eb',
      category: 'life',
      tags: ['待办', '跨端同步', '离线优先', '开源'],
      isOfficial: true,
      isPublic: true,
      audience: 'public',
      publicationStatus: 'published',
      status: 'approved',
      createdAt: TODO_LANDING_CREATED_AT,
      updatedAt: TODO_LANDING_UPDATED_AT,
    },
    highlights: [
      {
        icon: 'i-lucide-cloud-off',
        title: '离线优先与增量同步',
        description: '未登录即可本地保存全部清单与任务；登录云乐坊账号后自动通过 OAuth2 PKCE 与增量游标在多端实时同步。',
      },
      {
        icon: 'i-lucide-layout-grid',
        title: 'iOS / Android 原生小组件',
        description: 'iOS 提供 WidgetKit 桌面与锁屏交互组件、系统分享收集与快捷指令；Android 提供 3 款可拉伸 Glance 桌面小组件。',
      },
      {
        icon: 'i-lucide-folder-sync',
        title: '微软 To Do 一键迁移',
        description: 'Web 端内置只读 OAuth2 授权导入向导，完整保留清单、子步骤与关联链接，并支持全量 JSON 备份导出与导入。',
      },
      {
        icon: 'i-lucide-server',
        title: '开源可自建与墨水屏联动',
        description: '支持 Docker All-in-One、Cloudflare Workers + D1 与 PostgreSQL 自建，并支持向 Dot. 墨水屏自动推送今日待办。',
      },
    ],
    guides: [
      {
        title: '网页版与 PWA 桌面安装',
        summary: '打开 todo.yunle.fun 即可直接使用，无需强制登录；支持安装在浏览器作为独立窗口应用离线运行。',
        steps: [
          '访问 todo.yunle.fun，可先以本地离线模式创建清单与任务。',
          '登录后可在左下角账号菜单中将本地离线记录一键合并至云端账号。',
          '使用 Chrome / Edge / Safari 的「添加到主屏幕 / 安装应用」可获得原生窗口体验。',
        ],
      },
      {
        title: '移动端桌面小组件与提醒建议',
        summary: 'iOS 与 Android 原生客户端均支持本地通知完成 / 推迟 15 分钟、系统分享面板快速收集以及桌面小组件。',
        steps: [
          'Android 端可在应用内「云同步与账号」面板直接一键固定「我的一天 / 待办清单 / 快速添加」小组件。',
          '为避免国产系统省电策略延迟提醒，建议在系统应用设置中允许自启动并将省电策略设为「无限制」。',
          'iOS 端可在桌面或锁屏长按添加 WidgetKit 组件，或通过 Siri / 快捷指令快速录入。',
        ],
      },
      {
        title: '微软 To Do 迁移与自建说明',
        summary: '现有微软 To Do 用户可直接在线迁移；开发者与团队可参考接入文档部署私人实例。',
        steps: [
          '在 Web 端左下角菜单点击「从微软 To Do 导入」，按提示完成只读授权后即可预览并导入。',
          '已登录移动端会自动增量拉取同步迁移后的所有清单与待办。',
          '如需私有化部署或对接 OpenAPI 3.1，请点击下方文档入口查看完整指南。',
        ],
      },
    ],
    customShowcase: 'todo-multiplatform',
  },
}

/**
 * Look up static curated landing-page metadata by product slug.
 */
export function getAppLandingConfig(slug?: string | null): AppLandingConfig | null {
  const normalized = slug?.trim().toLowerCase()
  if (!normalized)
    return null
  return APP_LANDINGS[normalized] ?? null
}

/**
 * Return the fallback catalog record for an official product landing page when
 * the remote catalog has not indexed it yet.
 */
export function getAppLandingFallbackRecord(slug?: string | null): AppRecord | null {
  return getAppLandingConfig(slug)?.fallbackRecord ?? null
}

/**
 * Check whether an `AppRecord` came from the static fallback catalog rather than
 * the remote database (used to guard DB-only actions such as tipping).
 */
export function isFallbackAppRecord(app: Pick<AppRecord, '_id'>): boolean {
  return app._id.startsWith('official-')
}
