import type { ProductGroupId } from '../../shared/config/products'
import type { AppClientDownloads, AppRecord } from '../types/app'
import { CURATED_PRODUCT_SLUGS } from '../../shared/config/products'
import { todoWindowsFallback } from '../../shared/utils/todo-windows'
import { saierMacosFallback, saierWindowsFallback } from '../utils/saier-release'

export type AppLandingShowcaseId = 'todo-multiplatform' | 'saier-studio' | 'cook-kitchen' | 'life-moments' | 'yunbox-workflow'

export interface AppClientRuntimeConfigKeys {
  iosAppStoreUrl?: string
  iosTestFlightUrl?: string
  androidApkUrl?: string
  macosAppStoreUrl?: string
  macosDmgUrl?: string
  windowsStoreUrl?: string
  windowsInstallerUrl?: string
  linuxPackageUrl?: string
}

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

export interface AppLandingEntitlementRow {
  feature: string
  free: string
  member: string
  selfHosted?: string
}

export interface AppLandingEntitlements {
  title?: string
  summary: string
  footnote?: string
  pricingUrl?: string
  pricingLabel?: string
  rows: AppLandingEntitlementRow[]
}

export interface AppLandingConfig {
  slug: string
  productGroup: ProductGroupId
  tagline: string
  eyebrowTag?: string
  accent: string
  primaryActionLabel?: string
  deliveryBadges?: readonly string[]
  fallbackRecord: AppRecord
  clients?: AppClientDownloads
  runtimeConfigKeys?: AppClientRuntimeConfigKeys
  clientsSubtitle?: string
  docsUrl?: string
  docsLinkLabel?: string
  highlights: AppLandingHighlight[]
  entitlements?: AppLandingEntitlements
  guides: AppLandingGuideItem[]
  customShowcase?: AppLandingShowcaseId
}

const TODO_LANDING_CREATED_AT = 1796083200000
const TODO_LANDING_UPDATED_AT = 1796601600000
const SAIER_LANDING_CREATED_AT = 1767225600000
const SAIER_LANDING_UPDATED_AT = 1796601600000
const YUNMERCH_LANDING_CREATED_AT = 1798329600000
const YUNMERCH_LANDING_UPDATED_AT = 1798416000000
const COOK_LANDING_CREATED_AT = 1719792000000
const COOK_LANDING_UPDATED_AT = 1796601600000
const LIFE_LANDING_CREATED_AT = 1759276800000
const LIFE_LANDING_UPDATED_AT = 1796601600000
const YUNBOX_LANDING_CREATED_AT = 1798416000000
const YUNBOX_LANDING_UPDATED_AT = 1798416000000
const YUNYAN_LANDING_CREATED_AT = 1798329600000
const YUNYAN_LANDING_UPDATED_AT = 1798502400000

const APP_LANDINGS: Record<string, AppLandingConfig> = {
  todo: {
    slug: 'todo',
    productGroup: 'life',
    tagline: '简洁、离线优先的跨端待办工作台',
    eyebrowTag: '多端原生 + 开源自建',
    accent: '#2563eb',
    docsUrl: 'https://docs.yunle.fun/apps/todo',
    runtimeConfigKeys: {
      iosAppStoreUrl: 'todoIosAppStoreUrl',
      iosTestFlightUrl: 'todoIosTestFlightUrl',
      androidApkUrl: 'todoAndroidApkUrl',
      macosAppStoreUrl: 'todoMacosAppStoreUrl',
      macosDmgUrl: 'todoMacosDmgUrl',
      windowsStoreUrl: 'todoWindowsStoreUrl',
      windowsInstallerUrl: 'todoWindowsInstallerUrl',
    },
    clientsSubtitle: '选择设备下载客户端，使用云乐坊账号或连接自己的同步服务',
    clients: {
      macos: {
        minimumVersion: 'macOS 15+',
        dmgUrl: 'https://github.com/YunLeFun/todo/releases/download/macos-v1.0.3/YunTodo-macOS-universal.dmg',
        actionLabel: '下载通用版 DMG',
        description: '三栏视图，支持快捷键和本地提醒。',
      },
      ios: {
        minimumVersion: '17+',
        description: '用锁屏小组件和 Siri 快捷指令管理待办。',
        testFlightUrl: 'https://testflight.apple.com/join/5hP2TQn8',
      },
      web: {
        description: '打开即用，支持离线存储。也可通过浏览器安装 PWA。',
      },
      android: {
        minimumVersion: 'Android 8.0+',
        description: '桌面查看清单，在通知中完成任务。',
        apkUrl: 'https://github.com/YunLeFun/todo/releases/latest/download/yunle-todo.apk',
      },
      windows: {
        minimumVersion: 'Windows 10 2004+ / 11',
        ...todoWindowsFallback,
        actionLabel: '下载 x64 ZIP',
        description: 'Intel 和 AMD 电脑选 x64，骁龙电脑选 ARM64。完整解压后运行 YunTodo.exe。独立版未签名，系统可能提示未知发布者。',
      },
      releasesDescription: '查看版本说明、SHA-256 校验值、Windows MSIX 和 Android APK。',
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
        title: '微软 To Do 导入与托管',
        description: '普通用户可在 Web 端免费预览选单导入（自动去重）；会员额外解锁服务端加密托管持续授权与图片附件转存云盘。',
      },
      {
        icon: 'i-lucide-server',
        title: '开源可自建与墨水屏联动',
        description: '支持 Docker、Cloudflare Workers 与 PostgreSQL 自建；普通用户免费支持 Dot. 墨水屏实时预览与手动推送，会员支持变更自动推送。',
      },
    ],
    entitlements: {
      title: '免费基础版与云乐坊会员权益对照',
      summary: '核心生产力、多端同步与数据导出永久免费；云盘容量与云乐坊全站通用共享，待办文本记录不占用云盘空间。',
      footnote: '会员到期后不删除任何既有待办或附件（仅暂停新增超限记录与新上传，现有数据始终可读、可改、可完成、可删、可导出）。',
      pricingUrl: '/pricing',
      pricingLabel: '查看 / 开通云乐坊会员',
      rows: [
        {
          feature: '基础能力与多端同步',
          free: '离线可用、Web / iOS / Android 同步、提醒、重复、小组件与 JSON 导出',
          member: '同左（全量基础能力永久免费）',
          selfHosted: '全功能解锁',
        },
        {
          feature: '待办总条数上限',
          free: '2,000 条（含已完成，支持一键清理已完成释放名额；清单与分组不限）',
          member: '不限条数',
          selfHosted: '不限（支持 TODO_FREE_MAX_TASKS 自定义）',
        },
        {
          feature: '全站共享云盘与图片附件',
          free: '100 MiB（与云乐坊其他应用共享；单图最大 10 MiB / 每任务 20 张）',
          member: '1 GiB 起（与云乐坊扩容包/赠送叠加，全站共享）',
          selfHosted: '由实例环境变量与对象存储配置决定',
        },
        {
          feature: '微软 To Do',
          free: 'Web 端手动预览与选清单导入（免费、可重复导入自动去重）',
          member: '服务端加密托管持续授权 + 跨端一键补录 + 图片附件自动转存',
          selfHosted: '配置凭据后全部开放',
        },
        {
          feature: 'Dot. 墨水屏',
          free: '配置保存、实时预览与手动推送（60 秒冷却）',
          member: '待办变更自动推送（含微软托管同步触发）',
          selfHosted: '配置凭据后全部开放',
        },
      ],
    },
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
        title: '连接自建同步服务',
        summary: '使用支持自建服务的客户端，无需重新编译。iOS 新版以 TestFlight 审核进度为准。',
        steps: [
          '浏览器直接打开自建实例，在账号菜单选择「复制同步服务地址」。请使用可信的 HTTPS 地址。',
          'Android、iOS 和 macOS 打开账号设置中的「同步服务」，粘贴地址，检查并保存后完全退出再打开。Windows 在「设置与数据管理」中检查并切换。',
          '确认当前服务后登录自建账号。各服务的数据独立保留，不会自动迁移。部署和连接排查请查看开发者文档。',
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
  saier: {
    slug: 'saier',
    productGroup: 'creative',
    tagline: '打开就能画的轻量化绘板，保留顺手压感、纯净延时与作品保护',
    eyebrowTag: '浏览器即开即画 · Windows 桌面版已上线',
    accent: '#2563eb',
    clientsSubtitle: '专注纯手绘创作 · 作品归你所有 · 云乐坊统一账号同步',
    docsUrl: 'https://docs.saier.yunle.fun',
    docsLinkLabel: '查看使用手册与开源文档',
    runtimeConfigKeys: {
      macosDmgUrl: 'saierMacosDmgUrl',
      windowsInstallerUrl: 'saierWindowsInstallerUrl',
    },
    clients: {
      web: {
        badgeLabel: '即开即画 · PWA',
        description: '打开浏览器直接起稿，自动保存不怕丢稿；支持跨设备同步工程与笔刷库、多人共享画房及快速水印。',
        actionLabel: '打开在线画板',
      },
      macos: {
        minimumVersion: 'macOS 15+',
        dmgUrl: saierMacosFallback,
        actionLabel: '下载 Apple 芯片版',
        description: '原生数位板低延迟压感与 SAI2 风格抖动修正，支持 30 秒纯净延时导出、多图层 PSD 与 3D 构图参考。',
      },
      windows: {
        minimumVersion: 'Windows 10 / 11 · x64',
        installerUrl: saierWindowsFallback.installer,
        actionLabel: '下载安装版 (.exe)',
        description: '原生 WinUI 3 + DX12 自包含桌面端（免单独安装 .NET）。按 W 切换压感水彩，轻压取色、加压上色，支持数位板压感曲线、防抖与多图层 PSD。',
      },
      githubReleasesUrl: 'https://github.com/YunYouJun/saier/releases',
      releasesDescription: '查看版本更新日志、桌面安装包、校验值、Blender 构图插件与 @saier/* 开源包',
    },
    fallbackRecord: {
      _id: 'official-saier',
      marketShortName: 'saier',
      ownerLogin: 'YunYouJun',
      developerName: '云乐坊',
      name: '云绘',
      slug: 'saier',
      description: '专注纯手绘体验的跨端绘画工作台：网页端零安装即开即画，自动存稿防丢、支持快速水印与多人共享画房；桌面端带来低延迟数位板压感、30 秒纯净延时录像与多图层 PSD 互通。',
      githubRepo: 'YunYouJun/saier',
      websiteUrl: 'https://saier.yunle.fun',
      supportUrl: 'https://docs.saier.yunle.fun/guide/getting-started',
      privacyPolicyUrl: 'https://www.yunle.fun/docs/privacy-policy',
      logo: 'https://yunlefun-cos-1253292018.cos.ap-shanghai.myqcloud.com/desktop/app-icons/v1/pixi-painter.webp',
      emoji: '🎨',
      themeColor: '#2563eb',
      category: 'creative',
      tags: ['绘画', '压感笔刷', '延时录像', '快速水印', '开源'],
      isOfficial: true,
      isPublic: true,
      audience: 'public',
      publicationStatus: 'published',
      status: 'approved',
      createdAt: SAIER_LANDING_CREATED_AT,
      updatedAt: SAIER_LANDING_UPDATED_AT,
    },
    highlights: [
      {
        icon: 'i-lucide-brush',
        title: '顺手压感与防抖手感',
        description: '内置勾线、铅笔、水彩、喷枪等多款画意笔刷与防抖修正；桌面端进一步带来接近 SAI2 的低延迟压感、水彩湿混色与参考线稿填色。',
      },
      {
        icon: 'i-lucide-film',
        title: '30 秒纯净绘画延时',
        description: '画画时自动在后台记录绘制过程，不录工具栏与界面遮挡，画完一键导出 30 秒精华过程视频，发图自证手绘更省心。',
      },
      {
        icon: 'i-lucide-shield-check',
        title: '快速水印与作品保护',
        description: '拖入成图即刻进入原像素快速水印工作台，支持平铺与署名防盗保护，后续将开放更多自定义水印样式与个人签章预设。',
      },
      {
        icon: 'i-lucide-hard-drive-download',
        title: '自动存稿不丢图 · PSD 互通',
        description: '网页端每次落笔都会自动本地保存，误关页面或刷新也不丢稿；桌面端支持安全增量存盘，并可原生导入导出多图层 PSD。',
      },
      {
        icon: 'i-lucide-users',
        title: '云端同步与多人共享画房',
        description: '登录云乐坊账号即可跨设备同步工程与个人笔刷库；生成链接就能拉朋友进同一个画房实时联机涂鸦或直播作画。',
      },
      {
        icon: 'i-lucide-box',
        title: '3D 构图参考与开源生态',
        description: '桌面端支持 3D 构图参考与 Blender 5.2 实时同步机位；核心画板引擎模块化开源，兼容 .myb 笔刷，并面向开发者提供开放扩展协议。',
      },
    ],
    guides: [
      {
        title: '网页端即开即画与跨设备同步',
        summary: '无需安装，打开 saier.yunle.fun 即可开始创作，本地自动存稿，登录后可同步作品与常用笔刷。',
        steps: [
          '打开 saier.yunle.fun 直接起稿，每次落笔与图层调整都会自动保存在本地浏览器，防误关丢稿。',
          '登录云乐坊统一账号，即可云端备份工程并在不同设备间同步你的自定义笔刷库。',
          '点击分享链接即可开启多人共享画房，与朋友一起画画或演示绘制步骤。',
        ],
      },
      {
        title: '快速水印保护与导出纯净延时',
        summary: '画完发图前，可原地给原图加水印防盗，或直接导出不含工具栏干扰的绘制过程回放。',
        steps: [
          '将成图直接拖入工作台或访问 /watermark-lab，即可按原像素尺寸进入快速水印模式（后续还将支持自定义水印素材与预设模板）。',
          '网页端支持笔迹倍速回放；桌面端自动记录纯净画布过程，可一键导出 30 秒延时 MP4。',
          '支持导出高清 PNG 与多图层 PSD，方便与 SAI2、CSP、Photoshop 等常用软件无缝衔接。',
        ],
      },
      {
        title: '桌面版下载、Blender 联动与开源开发（进阶）',
        summary: 'Windows 用户可以选择安装版或便携版，也可以从源码构建桌面应用。',
        steps: [
          '在客户端下载区选择 Windows 安装包（.exe），或将便携版（.zip）完整解压后运行 SaierWin.exe（请将 saier_studio_ffi.dll 及同目录运行时文件保留在同一文件夹）。',
          '桌面端源码开放于 YunYouJun/saier，Windows 可执行 pnpm studio:win:desktop、macOS 可执行 pnpm studio:macos:app 启动本地原生预览。',
          '前端开发者可通过 pnpm add saier 集成模块化的画板运行时，兼容 .myb 与自定义笔刷预设。',
          '桌面端另提供默认关闭的可选扩展接口（含 Blender 5.2 机位桥接与本地隔离草稿层自动化协议），详见开发文档。',
        ],
      },
    ],
    customShowcase: 'saier-studio',
  },
  yunmerch: {
    slug: 'yunmerch',
    productGroup: 'creative',
    tagline: '吧唧、立牌与同人周边印前 3D 工坊，零门槛在线试玩 + 全平台原生客户端',
    eyebrowTag: '21 套谷子模板 · iOS / macOS / Windows 原生引擎',
    accent: '#2563eb',
    clientsSubtitle: '先在网页免费试玩 · 原生端享 120Hz 物理手感、本地 .saiermerch 工程与硬件视频导出',
    docsUrl: 'https://docs.saier.yunle.fun/design/merch-native',
    docsLinkLabel: '查看云造架构与原生客户端文档',
    runtimeConfigKeys: {
      iosAppStoreUrl: 'yunmerchIosAppStoreUrl',
      iosTestFlightUrl: 'yunmerchIosTestFlightUrl',
      macosAppStoreUrl: 'yunmerchMacosAppStoreUrl',
      macosDmgUrl: 'yunmerchMacosDmgUrl',
      windowsStoreUrl: 'yunmerchWindowsStoreUrl',
      windowsInstallerUrl: 'yunmerchWindowsInstallerUrl',
    },
    clients: {
      web: {
        badgeLabel: '零安装在线试玩',
        description: '打开 saier.yunle.fun/merch/ 立即排稿、查出血、看 3D 样机、玩揭贴纸/摇挂件并导出印刷稿与展示图。',
        actionLabel: '打开在线试玩',
      },
      ios: {
        minimumVersion: 'iOS / iPadOS 26+',
        statusLabel: 'TestFlight 准备中',
        description: '原生 SwiftUI Liquid Glass + Metal 120Hz 舞台，支持 CoreHaptics 触感震动、VideoToolbox 硬编导出与 .saiermerch 工程管理。',
      },
      macos: {
        minimumVersion: 'macOS 26+ · Apple Silicon',
        statusLabel: '即将开放下载',
        description: '三栏原生 macOS Liquid Glass 工作台，支持 ⌘K AI 指令操作、21 套同人模板、自动刀模与高清印前/动态视频导出。',
      },
      windows: {
        minimumVersion: 'Windows 10 / 11 · x64',
        statusLabel: '即将开放下载',
        description: '原生 WinUI 3 Fluent 2 + DX12 自包含客户端（免装 .NET），支持 Media Foundation 音画硬编与 Ctrl+K AI 助手。',
      },
      githubReleasesUrl: 'https://github.com/YunYouJun/saier/releases',
      releasesDescription: '查看源码构建说明、发行包、SHA-256 校验值与 saier-merch-mcp 无头 AI 工具服务',
    },
    fallbackRecord: {
      _id: 'official-yunmerch',
      marketShortName: 'yunmerch',
      ownerLogin: 'YunYouJun',
      developerName: '云乐坊',
      name: '云造',
      slug: 'yunmerch',
      description: '面向同人画师、约稿单主与摊主的跨端周边印前与 3D 样机工坊：内置 21 套徽章/立牌/挂件/票根/同人志模板、192×192 自动刀模线、印前检查、烫金/幻彩工艺、同人摊位图、6 秒互动试玩视频与 AI 操作。',
      githubRepo: 'YunYouJun/saier',
      websiteUrl: 'https://saier.yunle.fun/merch/',
      supportUrl: 'https://docs.saier.yunle.fun/design/merch-native',
      privacyPolicyUrl: 'https://www.yunle.fun/docs/privacy-policy',
      emoji: '✨',
      themeColor: '#2563eb',
      category: 'creative',
      tags: ['同人周边', '谷子', '刀模', '3D 样机', '印前检查', 'AI'],
      isOfficial: true,
      isPublic: true,
      audience: 'public',
      publicationStatus: 'published',
      status: 'approved',
      createdAt: YUNMERCH_LANDING_CREATED_AT,
      updatedAt: YUNMERCH_LANDING_UPDATED_AT,
    },
    highlights: [
      {
        icon: 'i-lucide-layers',
        title: '21 套同人谷子与印刷模板',
        description: '内置吧唧徽章、亚克力立牌/挂件、流麻、票根、拍立得、明信片、色纸与可调书脊同人志封面等常用规格，支持自定义毫米尺寸。',
      },
      {
        icon: 'i-lucide-scan-line',
        title: '192×192 自动刀模与印前检查',
        description: '从透明插画自动提取亚克力异形刀线并合并孤立区域，实时校验有效 PPI、出血覆盖、安全边距、退化刀线与立牌插脚槽宽。',
      },
      {
        icon: 'i-lucide-sparkles',
        title: '实物烫金工艺与同人摊位宣图',
        description: '组合亮面、磨砂、幻彩材质与烫金/烫银/玫瑰金局部烫印，一键切换背卡陈列或帆布包摊位构图并导出高清展示图 PNG。',
      },
      {
        icon: 'i-lucide-play-circle',
        title: '4 种互动试玩与 6 秒硬编视频',
        description: '支持揭贴纸、拆包装、撕卡片与摇挂件物理互动；原生端直调 VideoToolbox / Media Foundation 稳定导出带程序化音效的 6 秒 MP4。',
      },
      {
        icon: 'i-lucide-folder-archive',
        title: '.saiermerch 本地工程与统一 Rust 核心',
        description: '自包含工程归档支持多工程保存与 40 步印刷撤销栈；iOS、iPadOS、macOS 与 Windows 共享同一套 Rust + wgpu 31 几何与渲染引擎。',
      },
      {
        icon: 'i-lucide-bot',
        title: '内置 AI 助手与 MCP 自动化',
        description: '桌面端支持 ⌘K / Ctrl+K 中英文自然语言指令（离线规划 + 可选云端模型），另提供 saier-merch-mcp 无头 stdio 服务对接外部 Agent。',
      },
    ],
    guides: [
      {
        title: '网页在线试玩 vs 原生客户端怎么选',
        summary: '零门槛快速排稿与社交分享推荐直接打开网页版，长期管理多工程、追求触感与硬件视频导出推荐原生端。',
        steps: [
          '打开 saier.yunle.fun/merch/ 即可免安装在线试玩，本地处理图片，支持直达链接分享（如 #motion/peel、#motion/swing）。',
          '原生客户端（iOS / iPadOS / macOS / Windows）提供 .saiermerch 本地多工程管理、120Hz 原生渲染、CoreHaptics 触感与硬件 MP4 编码。',
          '两套入口共用同一套印刷模板契约与黄金测试集，保障出血、裁切线、刀模与印前检查结果一致。',
        ],
      },
      {
        title: '导入插画、检查出血与导出印刷稿/刀线',
        summary: '三步完成排稿与送印前复核，避免漏出血、分辨率不足或刀线越界。',
        steps: [
          '选择 21 套内置模板之一（或输入工厂毫米规格），拖入或选择透明 PNG / JPG / WebP 插画。',
          '让画面背景铺满红色出血线、关键文字与人脸保持在绿色安全线内；透明图可自动生成亚克力刀模参考。',
          '打开「印前检查」确认有效分辨率与风险项，随后导出带 pHYs DPI 的印刷稿 PNG、成品裁切图、校对图或毫米画幅 SVG 刀线。',
        ],
      },
      {
        title: '从源码构建各平台原生端与接入 MCP',
        summary: '官方发行包上线前，可从 YunYouJun/saier 仓库直接构建原生应用或启动 MCP 工具服务。',
        steps: [
          'macOS / iOS：在仓库根目录运行原生构建脚本（apps/merch-apple + saier-merch-ffi），产出 YunMerch.app 或 iOS Simulator 包。',
          'Windows：在 Windows 环境编译 apps/merch-windows（WinUI 3 + DX12 + saier_merch_ffi.dll），打包绿色便携版 ZIP。',
          'AI 自动化：运行 pnpm merch:mcp 启动 saier-merch-mcp stdio JSON-RPC 服务，向 Claude Desktop / Cursor / Codex CLI 暴露 8 个制品工具。',
        ],
      },
    ],
  },
  cook: {
    slug: 'cook',
    productGroup: 'life',
    tagline: '食用手册 —— 有什么食材，就做什么菜',
    eyebrowTag: '云食册 · 食用手册',
    accent: '#d97706',
    clientsSubtitle: 'Web 极速找菜 · iOS App Store 已上架 · 开源可自建',
    docsUrl: 'https://cook.yunle.fun',
    docsLinkLabel: '查看官网与开发文档',
    runtimeConfigKeys: {
      iosAppStoreUrl: 'cookIosAppStoreUrl',
      iosTestFlightUrl: 'cookIosTestFlightUrl',
      androidApkUrl: 'cookAndroidApkUrl',
    },
    clients: {
      web: {
        badgeLabel: 'PWA',
        description: '打开「食用手册」网页版即可按食材、厨具与忌口找菜，基础找菜无需注册账号，支持收藏与私人菜谱',
        actionLabel: '打开网页版',
      },
      ios: {
        appStoreUrl: 'https://apps.apple.com/cn/app/id6824589542',
        minimumVersion: 'iOS 17 / iPadOS 17+',
        description: 'App Store 已上架「云食册 - 食用手册」，原生 SwiftUI 承接冰箱食材库存、私人菜谱整理与逐步烹饪',
      },
      android: {
        minimumVersion: 'Android 8.0+',
        statusLabel: '原生预览开发中',
        description: '基于 Kotlin + Jetpack Compose 与 Material 3 构建，离线找菜与厨房工作台逐步对齐中',
      },
      githubReleasesUrl: 'https://github.com/YunYouJun/cook/releases',
      releasesDescription: '查看版本发布日志、菜谱构建归档与后续多端安装产物',
    },
    fallbackRecord: {
      _id: 'official-cook',
      marketShortName: 'cook',
      ownerLogin: 'YunYouJun',
      developerName: '云乐坊',
      name: '云食册',
      slug: 'cook',
      description: '云食册（原食用手册）：按手边食材、厨具与忌口快速找到今天能做的菜，Web 端零门槛即开即用，iOS 原生承接冰箱库存、私人菜谱与逐步烹饪管理。',
      githubRepo: 'YunYouJun/cook',
      websiteUrl: 'https://cook.yunyoujun.cn',
      backupUrl: 'https://cook.yunle.fun',
      supportUrl: 'https://cook.yunle.fun/guide/ios-beta#feedback',
      privacyPolicyUrl: 'https://cook.yunle.fun/privacy',
      logo: 'https://cook.yunle.fun/pwa-512x512.png',
      emoji: '🥬',
      themeColor: '#d97706',
      category: 'life',
      tags: ['做饭', '菜谱', '跨端', '开源'],
      isOfficial: true,
      isPublic: true,
      audience: 'public',
      publicationStatus: 'published',
      status: 'approved',
      createdAt: COOK_LANDING_CREATED_AT,
      updatedAt: COOK_LANDING_UPDATED_AT,
    },
    highlights: [
      {
        icon: 'i-lucide-utensils',
        title: '按食材与厨具快速找菜',
        description: '勾选手边现有食材、厨具与忌口条件，立刻匹配当前能做的家常菜与视频参考；Web 端打开即用，无需注册登录。',
      },
      {
        icon: 'i-lucide-refrigerator',
        title: 'iOS 云食册与冰箱管理',
        description: 'App Store 原生「云食册」打通记录冰箱食材、按库存找菜与逐步烹饪计时，打造可持续维护的个人数字厨房。',
      },
      {
        icon: 'i-lucide-book-marked',
        title: '饮食目标、忌口与私人菜谱',
        description: '支持按饮食目标与带饭场景筛选菜谱，收藏常做菜式并整理私人做法，保留本地 JSON 导入导出迁移能力。',
      },
      {
        icon: 'i-lucide-server',
        title: '开源菜谱数据与 Docker 自建',
        description: '完整菜谱构建脚本与 Web 应用开源，支持飞书表格 / CSV 转换，可通过 Docker Compose 快速部署私有实例。',
      },
    ],
    guides: [
      {
        title: 'Web「食用手册」快速找菜',
        summary: '打开 cook.yunyoujun.cn 即可围绕“选食材 → 找到菜谱 → 打开做法”极速完成找菜，支持 PWA 添加到桌面离线查看。',
        steps: [
          '在网页版勾选当前手头拥有的蔬菜、肉类与常用厨具，即可过滤出匹配菜谱与对应教程来源。',
          '通过忌口与饮食目标标签进一步排除不适合的食材，或收藏常做的拿手菜。',
          '登录后可将收藏与私人菜谱关联云乐坊账号，后续随时导出 JSON 备份。',
        ],
      },
      {
        title: '在 App Store 下载「云食册」iOS 版',
        summary: 'iPhone 与 iPad 用户可直接在 App Store 搜索或点击上方按钮安装「云食册」，体验更完整的个人厨房管理流。',
        steps: [
          '点击「App Store」按钮前往下载安装（需 iOS 17 / iPadOS 17 或更新版本）。',
          '在「冰箱」中录入已有食材后，可一键匹配库存菜谱并跟着逐步烹饪计时完成整道菜。',
          '使用中如有建议或想提前参与新功能外测，可通过支持入口反馈或查看 iOS 内测指南。',
        ],
      },
      {
        title: 'Docker 私有化部署与菜谱投稿',
        summary: '开发者可通过 Docker Compose 自建服务，厨艺爱好者也能通过公开表格投稿补充更多家常菜谱。',
        steps: [
          '克隆 YunYouJun/cook 仓库后执行 docker compose up -d --build 即可在本地启动容器化服务。',
          '仓库内置 pnpm fetch 与 pnpm convert 命令，方便将公开菜谱表或本地 CSV 转为标准 JSON 数据。',
          '如需投稿新菜谱或纠错，可前往官网的「投稿与反馈」入口提交记录。',
        ],
      },
    ],
    customShowcase: 'cook-kitchen',
  },
  life: {
    slug: 'life',
    productGroup: 'life',
    tagline: '把值得记住的生活瞬间，做成可以收藏、把玩的专属纪念章',
    eyebrowTag: 'iOS 公开内测 + 原生隐私优先',
    accent: '#2563eb',
    clientsSubtitle: '本地 SwiftData + iCloud 私有同步 · 完整 ZIP 存档可随时带走',
    docsUrl: 'https://life.yunle.fun',
    docsLinkLabel: '访问云生官网与迁移说明',
    runtimeConfigKeys: {
      iosAppStoreUrl: 'lifeIosAppStoreUrl',
      iosTestFlightUrl: 'lifeIosTestFlightUrl',
      androidApkUrl: 'lifeAndroidApkUrl',
    },
    clients: {
      web: false,
      ios: {
        testFlightUrl: 'https://testflight.apple.com/join/uDjccAxy',
        minimumVersion: 'iOS 26+',
        description: '原生 Swift 6 / SwiftUI + SwiftData（App Store 审核中，可先加入公开 TestFlight），支持微成就纪念章、人生指南、想做清单与 iCloud 同步',
      },
      android: {
        minimumVersion: 'Android 8.0+',
        statusLabel: '离线指南预览开发中',
        description: '原生 Kotlin + Jetpack Compose 与 Material 3，支持离线浏览人生指南与本机「我的想做」清单',
      },
      githubReleasesUrl: 'https://github.com/YunYouJun/life/releases',
      releasesDescription: '查看开源仓库动态、内容指南数据更新与各平台构建说明',
    },
    fallbackRecord: {
      _id: 'official-life',
      marketShortName: 'life',
      ownerLogin: 'YunYouJun',
      developerName: '云乐坊',
      name: '云生',
      slug: 'life',
      description: '云生（人生成就与生活收藏）：把值得记住的生活瞬间做成专属纪念章，配套人生指南、我的想做清单、iCloud 私有同步与完整 ZIP 本地存档。',
      githubRepo: 'YunYouJun/life',
      supportUrl: 'https://life.yunle.fun',
      privacyPolicyUrl: 'https://life.yunle.fun/privacy',
      emoji: '🌟',
      themeColor: '#2563eb',
      category: 'life',
      tags: ['人生成就', '纪念章', 'iOS 原生', '开源'],
      isOfficial: true,
      isPublic: true,
      audience: 'public',
      publicationStatus: 'published',
      status: 'approved',
      createdAt: LIFE_LANDING_CREATED_AT,
      updatedAt: LIFE_LANDING_UPDATED_AT,
    },
    highlights: [
      {
        icon: 'i-lucide-award',
        title: '专属微成就纪念章',
        description: '为值得记住的生活时刻铸造专属纪念章，支持愿望分类、期许时间与自定义图片徽章，随时重温每一次小小突破。',
      },
      {
        icon: 'i-lucide-compass',
        title: '人生指南与「我的想做」',
        description: '内置持续共创的人生指南条目库，浏览感兴趣的生活体验时一键「加入想做」，逐步规划并点亮个人里程碑。',
      },
      {
        icon: 'i-lucide-cloud',
        title: 'iCloud 私有同步与本地优先',
        description: '基于 SwiftData 与 Apple CloudKit 私有数据库同步，个人瞬间与照片仅存留在你的本机与个人 iCloud 空间中。',
      },
      {
        icon: 'i-lucide-archive',
        title: '完整 ZIP 存档与旧版迁移',
        description: '支持一键导出含成就、想做清单与原图的完整 ZIP 压缩备份，并兼容从早期原型导出 JSON 无损迁入原生客户端。',
      },
    ],
    guides: [
      {
        title: '通过 TestFlight 抢先体验 iOS 版',
        summary: '云生原生 iOS 客户端已开放公开 TestFlight 内测邀请，正式 App Store 版本正在审核准备中。',
        steps: [
          '在 iPhone 上先安装苹果官方 TestFlight 应用，随后点击本页的「TestFlight 内测」链接加入公开测试组。',
          '安装后即可在离线状态下创建微成就纪念章、浏览人生指南并开启 iCloud 同步。',
          '如设备曾安装早期开发包，建议先在旧版「我的 › 存档与迁移」导出备份，再迁入正式 TestFlight 构建。',
        ],
      },
      {
        title: '导出与恢复完整 ZIP 存档（含旧版迁移）',
        summary: '所有个人数据都支持脱离平台导出：一份 ZIP 即可带走成就记录、想做清单与高清纪念照片。',
        steps: [
          '在应用内打开「我的 › 存档与迁移」，点击「导出存档」即可保存完整 ZIP 备份包。',
          '更换设备或重装后选择「从存档恢复」，系统会自动按较新版本合并补入缺失条目。',
          '早期 Ionic / Capacitor 原型用户也可直接导入历史导出的 JSON 文件完成迁移。',
        ],
      },
      {
        title: 'Android 原生离线预览与开源内容共创',
        summary: 'Android 客户端正在基于 Kotlin + Jetpack Compose 稳步推进，人生指南内容库向社区开源维护。',
        steps: [
          '当前 Android 版已支持离线浏览人生指南、查看条目详情并保存本机「我的想做」清单。',
          '开发者可克隆 YunYouJun/life 仓库并在 apps/android 中编译调试版 APK 体验。',
          '欢迎通过 GitHub 仓库的 packages/content YAML 参与人生指南条目共创与完善。',
        ],
      },
    ],
    customShowcase: 'life-moments',
  },
  yunbox: {
    slug: 'yunbox',
    productGroup: 'developer',
    tagline: '代码交给 Git，素材交给云匣 — 兼容 Git LFS 的素材托管与推送保护',
    eyebrowTag: 'macOS + Windows 原生客户端 · CLI 开源',
    accent: '#2563eb',
    clientsSubtitle: 'macOS 通用版已提供直接下载，Windows 客户端将从下个 Release 起随包附带',
    docsUrl: 'https://yunbox.yunle.fun/',
    docsLinkLabel: '查看官网与完整文档',
    runtimeConfigKeys: {
      macosDmgUrl: 'yunboxMacosDmgUrl',
      windowsInstallerUrl: 'yunboxWindowsInstallerUrl',
    },
    clients: {
      web: false,
      macos: {
        minimumVersion: 'macOS 14+',
        dmgUrl: 'https://github.com/YunLeFun/yunbox/releases/latest/download/YunBox-macOS.zip',
        actionLabel: '下载通用版 ZIP',
        description: '原生 SwiftUI 客户端（Apple Silicon 与 Intel 通用），已签名公证并支持 Sparkle 自动更新。',
      },
      windows: {
        minimumVersion: 'Windows 10 / 11 · x64',
        installerUrl: 'https://github.com/YunLeFun/yunbox/releases',
        actionLabel: '前往 Releases 下载',
        description: '原生 WinUI 3 自包含桌面端（支持托盘冻结管理、推送检查与历史回看）。下个 Release 起将自动附带 YunBox-Windows-x64.zip。',
      },
      linux: {
        minimumVersion: 'npm · 跨平台 CLI',
        packageUrl: 'https://yunbox.yunle.fun/guide/',
        statusLabel: 'CLI 支持',
        actionLabel: '查看 CLI 安装指南',
        description: '通过 npm 安装 yunbox CLI 与 Git LFS 自定义传输代理，支持 macOS、Windows 与 Linux。',
      },
      githubReleasesUrl: 'https://github.com/YunLeFun/yunbox/releases',
      releasesDescription: '查看版本更新日志、macOS 与 Windows 客户端安装包及 Sparkle 更新源。',
    },
    fallbackRecord: {
      _id: 'official-yunbox',
      marketShortName: 'yunbox',
      ownerLogin: 'YunLeFun',
      developerName: '云乐坊',
      name: '云匣',
      slug: 'yunbox',
      description: '代码交给 Git，素材交给云匣。兼容 Git LFS 的素材托管与推送保护工具，直连腾讯云 COS、Cloudflare R2 或 S3/MinIO，提供 macOS SwiftUI、Windows WinUI 3 原生客户端与开源 CLI。',
      githubRepo: 'YunLeFun/yunbox',
      websiteUrl: 'https://yunbox.yunle.fun',
      supportUrl: 'https://support.yunle.fun/feedback?product=yunbox',
      privacyPolicyUrl: 'https://www.yunle.fun/docs/privacy-policy',
      emoji: '📦',
      themeColor: '#2563eb',
      category: 'developer',
      tags: ['Git LFS', '素材托管', '推送保护', '开源'],
      isOfficial: true,
      isPublic: true,
      audience: 'public',
      publicationStatus: 'published',
      status: 'approved',
      createdAt: YUNBOX_LANDING_CREATED_AT,
      updatedAt: YUNBOX_LANDING_UPDATED_AT,
    },
    highlights: [
      {
        icon: 'i-lucide-shield-check',
        title: '推送前预算体检与拦截',
        description: '自动检测 Git pack、LFS 增量与单文件体积预算，拦截超限大文件误入 Git 历史，并支持原生确认弹窗与历史回看。',
      },
      {
        icon: 'i-lucide-hard-drive-upload',
        title: '直连自有对象存储',
        description: '兼容 Git LFS 自定义传输协议，直连腾讯云 COS、Cloudflare R2、AWS S3 或 MinIO，凭据仅保存在本机系统钥匙串。',
      },
      {
        icon: 'i-lucide-laptop',
        title: 'macOS & Windows 双端原生',
        description: 'macOS 采用 SwiftUI 打造并已签名公证；Windows 采用 WinUI 3 + .NET 10 自包含构建，轻快无浏览器套壳。',
      },
      {
        icon: 'i-lucide-terminal',
        title: 'CLI 与冻结时段保护',
        description: '开源命令行支持跨平台仓库初始化、钩子挂载与冻结时段管理，可防止工作日或发布窗口误推送大素材。',
      },
    ],
    guides: [
      {
        title: '安装桌面客户端',
        summary: 'macOS 用户可直接下载已公证的通用版 ZIP；Windows 用户可在 Release 发布后解压即用。',
        steps: [
          'macOS 点击上方「下载通用版 ZIP」，解压后将 YunBox.app 拖入「应用程序」，后续可通过 Sparkle 自动更新。',
          'Windows 用户关注 GitHub Releases 的下个版本，下载并完整解压 YunBox-Windows-x64.zip 后运行 YunBox.Desktop.exe。',
          '打开客户端后选择需要托管的 Git 仓库，即可查看体检报告与钩子状态。',
        ],
      },
      {
        title: '通过 CLI 快速接入仓库与对象存储',
        summary: '安装开源 CLI 后即可在 macOS、Windows 与 Linux 上配置 LFS 直连与推送保护。',
        steps: [
          '运行 npm install -g yunbox 安装命令行工具与 Git LFS 传输代理（需已安装 git 与 git-lfs）。',
          '在仓库目录配置腾讯云 COS、Cloudflare R2 或 S3/MinIO 凭据与存储前缀。',
          '执行 yunbox hook install --confirm 开启推送前原生确认弹窗，或使用 yunbox inspect --push 随时手动体检。',
        ],
      },
      {
        title: '设置冻结窗口与排查拦截',
        summary: '在关键时段限制大素材推送，并保留完整的本地拦截历史方便排查。',
        steps: [
          '使用 yunbox freeze set "Mo-Fr 09:00-18:00" 或在桌面端托盘菜单中快速开启、暂停冻结窗口。',
          '推送被拦截时，在报告页或历史窗口查看具体超限文件、Git 包大小与 LFS 增量详情。',
          '更多参数与 CI 集成方式请点击下方「查看官网与完整文档」。',
        ],
      },
    ],
    customShowcase: 'yunbox-workflow',
  },
  yunyan: {
    slug: 'yunyan',
    productGroup: 'developer',
    tagline: '面向博客与网站的第一方评论系统',
    eyebrowTag: '统一账号 + Vue SDK + 开源后台',
    accent: '#0284c7',
    primaryActionLabel: '打开 Kotodama 后台',
    deliveryBadges: ['Vue SDK', 'Valaxy 插件', 'REST API', 'Kotodama 后台'],
    docsUrl: 'https://github.com/YunLeFun/ylf/tree/main/packages/comments-vue',
    docsLinkLabel: '查看 Vue SDK 与 Valaxy 接入文档',
    fallbackRecord: {
      _id: 'official-yunyan',
      marketShortName: 'yunyan',
      ownerLogin: 'YunLeFun',
      developerName: '云乐坊',
      name: '云言',
      slug: 'yunyan',
      description: '云乐坊第一方通用评论系统，支持云乐坊统一账号登录、多租户站点隔离、默认与无头双风格 Vue 评论组件、Valaxy 插件与 Kotodama 审核后台。',
      githubRepo: 'YunLeFun/ylf',
      websiteUrl: 'https://kotodama.yunyoujun.cn',
      supportUrl: 'https://support.yunle.fun/',
      privacyPolicyUrl: 'https://www.yunle.fun/docs/privacy-policy',
      emoji: '💬',
      themeColor: '#0284c7',
      category: 'developer',
      tags: ['评论系统', 'Comments', 'Vue SDK', 'Valaxy', 'Kotodama'],
      isOfficial: true,
      isPublic: true,
      audience: 'public',
      publicationStatus: 'published',
      status: 'approved',
      createdAt: YUNYAN_LANDING_CREATED_AT,
      updatedAt: YUNYAN_LANDING_UPDATED_AT,
    },
    highlights: [
      {
        icon: 'i-lucide-user-check',
        title: '统一账号评论',
        description: '默认对接云乐坊统一账号登录，减少匿名灌水与重复注册，支持免登录点赞与举报，并自动关联历史评论邮箱头像。',
      },
      {
        icon: 'i-lucide-palette',
        title: '默认与无头双风格 SDK',
        description: '提供 @yunlefun/comments-vue 组件库，开箱即可适配晴空浅色与夜空深色主题，也支持 headless 无头模式自由定制界面。',
      },
      {
        icon: 'i-lucide-blocks',
        title: '多站点隔离与 Valaxy 集成',
        description: '按站点隔离评论数据，内置 valaxy-addon-yunle-comments 与标准 REST API，跟随站点语言自动切换中英文文案。',
      },
      {
        icon: 'i-lucide-shield-check',
        title: 'Kotodama 审核与迁移',
        description: '复用开源管理后台 Kotodama，支持切换查看多站点评论、审核与清理，并兼容 Waline / LeanCloud 历史数据导入。',
      },
    ],
    guides: [
      {
        title: '在 Valaxy 或 Vue 项目中接入云言',
        summary: '通过官方包安装评论组件，并配置对应站点的公开标识即可上线。',
        steps: [
          'Vue 3 项目安装 @yunlefun/comments-vue；Valaxy 博客安装 valaxy-addon-yunle-comments。',
          '在配置中填入云言服务地址与站点标识（siteId），按需选择默认风格或 headless 无头模式。',
          '确认站点语言设置，组件会自动跟随站点切换中英文界面与登录引导。',
        ],
      },
      {
        title: '使用 Kotodama 管理与审核评论',
        summary: '站长登录 Kotodama 后台后，可统一审核所有已授权应用的评论内容。',
        steps: [
          '点击上方「打开 Kotodama 后台」，选择「云言」后端并使用云乐坊账号完成登录。',
          '在顶部切换不同站点或应用，集中处理待审核、已发布、垃圾标记与举报评论。',
          '如需自托管管理台，也可从开源仓库 YunYouJun/kotodama 自行部署。',
        ],
      },
      {
        title: '迁移历史评论与邮箱头像',
        summary: '从旧评论系统平滑迁移时，可保留原有评论时间线与邮箱头像映射。',
        steps: [
          '导出原 Waline 或 LeanCloud 评论数据备份，确保包含邮箱、昵称、页面路径与时间字段。',
          '按迁移工具说明导入云言数据库，系统会为对应邮箱保留头像展示并在用户登录同邮箱账号时自动关联。',
          '切换线上站点组件前，核对文章路径映射与历史评论数量。',
        ],
      },
    ],
  },
}

export const CURATED_APP_LANDING_SLUGS = CURATED_PRODUCT_SLUGS

export function getCuratedAppLandings(): AppLandingConfig[] {
  return CURATED_PRODUCT_SLUGS
    .map(slug => APP_LANDINGS[slug])
    .filter((item): item is AppLandingConfig => Boolean(item))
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
 * Resolve runtime publicConfig client-download URL overrides for a curated landing slug.
 */
export function resolveLandingClientOverrides(
  slug: string | null | undefined,
  publicConfig: Record<string, unknown>,
): AppClientDownloads | undefined {
  const keys = getAppLandingConfig(slug)?.runtimeConfigKeys
  if (!keys)
    return undefined

  const read = (key?: string): string => {
    if (!key)
      return ''
    const value = publicConfig[key]
    return typeof value === 'string' ? value.trim() : ''
  }

  const iosAppStoreUrl = read(keys.iosAppStoreUrl)
  const iosTestFlightUrl = read(keys.iosTestFlightUrl)
  const macosAppStoreUrl = read(keys.macosAppStoreUrl)
  const windowsStoreUrl = read(keys.windowsStoreUrl)
  const androidApkUrl = read(keys.androidApkUrl)
  const macosDmgUrl = read(keys.macosDmgUrl)
  const windowsInstallerUrl = read(keys.windowsInstallerUrl)
  const linuxPackageUrl = read(keys.linuxPackageUrl)

  if (![iosAppStoreUrl, iosTestFlightUrl, androidApkUrl, macosAppStoreUrl, macosDmgUrl, windowsStoreUrl, windowsInstallerUrl, linuxPackageUrl].some(Boolean))
    return undefined

  return {
    ...((iosAppStoreUrl || iosTestFlightUrl)
      ? {
          ios: {
            ...(iosAppStoreUrl ? { appStoreUrl: iosAppStoreUrl } : {}),
            ...(iosTestFlightUrl ? { testFlightUrl: iosTestFlightUrl } : {}),
          },
        }
      : {}),
    ...(androidApkUrl ? { android: { apkUrl: androidApkUrl } } : {}),
    ...((macosAppStoreUrl || macosDmgUrl)
      ? {
          macos: {
            ...(macosAppStoreUrl ? { appStoreUrl: macosAppStoreUrl } : {}),
            ...(macosDmgUrl ? { dmgUrl: macosDmgUrl } : {}),
          },
        }
      : {}),
    ...((windowsStoreUrl || windowsInstallerUrl)
      ? {
          windows: {
            ...(windowsStoreUrl ? { storeUrl: windowsStoreUrl } : {}),
            ...(windowsInstallerUrl ? { installerUrl: windowsInstallerUrl } : {}),
          },
        }
      : {}),
    ...(linuxPackageUrl ? { linux: { packageUrl: linuxPackageUrl } } : {}),
  }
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
