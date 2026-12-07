import type { AppClientDownloads, AppRecord } from '../types/app'

export type AppLandingShowcaseId = 'todo-multiplatform' | 'saier-studio' | 'cook-kitchen' | 'life-moments'

export interface AppClientRuntimeConfigKeys {
  iosAppStoreUrl?: string
  iosTestFlightUrl?: string
  androidApkUrl?: string
  macosDmgUrl?: string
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

export interface AppLandingConfig {
  slug: string
  tagline: string
  eyebrowTag?: string
  accent: string
  fallbackRecord: AppRecord
  clients?: AppClientDownloads
  runtimeConfigKeys?: AppClientRuntimeConfigKeys
  clientsSubtitle?: string
  docsUrl?: string
  docsLinkLabel?: string
  highlights: AppLandingHighlight[]
  guides: AppLandingGuideItem[]
  customShowcase?: AppLandingShowcaseId
}

const TODO_LANDING_CREATED_AT = 1796083200000
const TODO_LANDING_UPDATED_AT = 1796601600000
const SAIER_LANDING_CREATED_AT = 1767225600000
const SAIER_LANDING_UPDATED_AT = 1796601600000
const COOK_LANDING_CREATED_AT = 1719792000000
const COOK_LANDING_UPDATED_AT = 1796601600000
const LIFE_LANDING_CREATED_AT = 1759276800000
const LIFE_LANDING_UPDATED_AT = 1796601600000

const APP_LANDINGS: Record<string, AppLandingConfig> = {
  todo: {
    slug: 'todo',
    tagline: '简洁、离线优先的跨端待办工作台',
    eyebrowTag: '多端原生 + 开源自建',
    accent: '#2563eb',
    docsUrl: 'https://docs.yunle.fun/apps/todo',
    runtimeConfigKeys: {
      iosAppStoreUrl: 'todoIosAppStoreUrl',
      iosTestFlightUrl: 'todoIosTestFlightUrl',
      androidApkUrl: 'todoAndroidApkUrl',
    },
    clients: {
      ios: {
        minimumVersion: 'iOS 17 / iPadOS 17+',
        testFlightUrl: 'https://testflight.apple.com/join/5hP2TQn8',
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
  saier: {
    slug: 'saier',
    tagline: '融合 SAI2 手感、原生引擎与 AI 协同的跨端绘画工作台',
    eyebrowTag: 'Web 在线画板 + Rust 原生桌面端',
    accent: '#2563eb',
    clientsSubtitle: 'Web 即开即画 · Rust 原生桌面引擎 · 云乐坊统一账号同步',
    docsUrl: 'https://docs.saier.yunle.fun',
    docsLinkLabel: '查看使用与架构文档',
    runtimeConfigKeys: {
      macosDmgUrl: 'saierMacosDmgUrl',
      windowsInstallerUrl: 'saierWindowsInstallerUrl',
    },
    clients: {
      web: {
        badgeLabel: 'PixiJS v8 · PWA',
        description: '浏览器即开即画，内置 IndexedDB 防丢草稿、云端项目与笔刷库同步、共享房间及快速水印工作台',
        actionLabel: '打开在线画板',
      },
      macos: {
        minimumVersion: 'macOS 13+',
        statusLabel: '原生桌面预览 · 支持脚本打包 DMG',
        description: 'Rust + SDL3 数位板压感 + wgpu GPU 渲染，支持纯净后台 30s 延时导出、多图层 PSD 与 MCP AI 协同',
      },
      windows: {
        minimumVersion: 'Windows 10 / 11',
        statusLabel: '桌面安装包适配中 · 支持源码构建',
        description: '共享纯 Rust 光栅与笔刷内核，支持多图层 PSD 互通、3D 参考与 Blender 5.2 实时桥接',
      },
      githubReleasesUrl: 'https://github.com/YunYouJun/saier/releases',
      releasesDescription: '查看公开版本发布日志、@saier/* 开源包归档、桌面端发行产物与 Blender 桥接插件',
    },
    fallbackRecord: {
      _id: 'official-saier',
      marketShortName: 'saier',
      ownerLogin: 'YunYouJun',
      developerName: '云乐坊',
      name: '云绘 Saier',
      slug: 'saier',
      description: '云乐坊旗下的双端绘画工作台：Web 端零安装即开即画，支持防丢草稿、云同步与多人协作房间；原生桌面端 Saier Studio 基于 Rust + wgpu + MCP，带来 SAI2 级低延迟手感、纯净后台延时录屏与 AI 影子分支协同。',
      githubRepo: 'YunYouJun/saier',
      websiteUrl: 'https://saier.yunle.fun',
      supportUrl: 'https://docs.saier.yunle.fun/guide/getting-started',
      privacyPolicyUrl: 'https://www.yunle.fun/docs/privacy-policy',
      logo: 'https://yunlefun-cos-1253292018.cos.ap-shanghai.myqcloud.com/desktop/app-icons/v1/pixi-painter.webp',
      emoji: '🎨',
      themeColor: '#2563eb',
      category: 'inspiration',
      tags: ['绘画', '原生引擎', 'AI 协同', '开源'],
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
        title: 'SAI2 / CSP 级画意手感',
        description: 'Web 端内置多款画意笔刷与防抖；桌面端接入 SDL3 原生压感与 SAI2 双模抖动修正，支持水彩湿混色、参考线稿封闭填色与矢量交点擦除。',
      },
      {
        icon: 'i-lucide-film',
        title: '双模录屏绘制与 30s 纯净延时',
        description: 'Web 端通过 saier.stroke-log.v1 独立倍速回放；桌面端采用 Commit 驱动零 UI 遮挡后台录制，一键导出 30s 精华延时 MP4、轨迹 MP4 与 PNG。',
      },
      {
        icon: 'i-lucide-sparkles',
        title: 'MCP + MVCC 影子分支 AI 协同',
        description: '内置 11 个标准 MCP 原语直控画布；AI 始终在隔离的 proposal/* 分支作画，支持半透明叠加与卷帘分屏对比，采纳后支持 Cmd/Ctrl+Z 单步整包撤回。',
      },
      {
        icon: 'i-lucide-hard-drive-download',
        title: '无感防丢草稿与多图层 PSD 互通',
        description: 'Web 端自动将工程防抖写入 IndexedDB 并配备离开守卫；桌面端支持 SQLite WAL + zstd 内容寻址增量存盘，原生导入导出多图层 PSD。',
      },
      {
        icon: 'i-lucide-users',
        title: '云同步、共享房间与快速水印',
        description: '支持云端项目库与账号级自定义笔刷库跨设备同步；一键分享链接开启实时协同画布或你画我猜；拖入图片即可直达快速水印工作台。',
      },
      {
        icon: 'i-lucide-box',
        title: '3D 参考桥接与 @saier/* 开源 SDK',
        description: '桌面端内置纯 Rust 3D 参考引擎并支持 Blender 5.2 LTS 实时桥接；Web 引擎模块化开源为 saier / @saier/core / @saier/pixi / @saier/vue，兼容 .myb 笔刷。',
      },
    ],
    guides: [
      {
        title: 'Web 在线画板、云同步与快速水印',
        summary: '打开 saier.yunle.fun 即可零安装开始绘画，本地自动落盘防丢草稿，登录云乐坊账号即可同步工程与个人笔刷库。',
        steps: [
          '访问 saier.yunle.fun 直接起稿，每次落笔与图层变更都会自动防抖保存至本地 IndexedDB 草稿。',
          '通过右上角登录云乐坊统一账号，可在线上传云端工程并在跨设备间同步个人自定义笔刷库（brush-library.saier.brushes.json）。',
          '将图片直接拖入工作台或访问 /watermark-lab，即可按原像素尺寸进入快速水印模式并随时切回完整绘画工具。',
        ],
      },
      {
        title: '运行原生桌面端 Saier Studio（Rust + wgpu）',
        summary: 'Saier Studio 以 Rust + SDL3 + wgpu 打造，提供低延迟数位板手绘、30s 纯净延时成片与多图层 PSD 互通。',
        steps: [
          '克隆 YunYouJun/saier 仓库并准备 Rust 工具链，在仓库根目录执行 pnpm studio:desktop 即可启动原生桌面工作台。',
          'macOS 用户可运行 pnpm studio:macos:app 构建并打开本地化 .app（或 --release --dmg 生成分发镜像）。',
          '在设置中可一键切换 SAI2 / CSP / Photoshop 快捷键方案，或导出 30s 延时 MP4 与多图层 PSD 文件。',
        ],
      },
      {
        title: '接入 MCP AI 协同与 Blender 5.2 实时桥接',
        summary: '通过标准 JSON-RPC stdio MCP 服务让 AI Agent 在独立 MVCC 影子分支协助铺色，并可联动 Blender 5.2 同步 3D 构图参考。',
        steps: [
          '执行 cargo run -p saier-studio -- mcp-stdio 启动无头或联机 MCP Server，对接 Claude / Codex 等支持 MCP 的客户端。',
          'AI 提案在 proposal/* 影子分支生成后，可在桌面端使用半透明叠加或卷帘对比预览，按 Enter 采纳、分叉为 AiDraft 或 Esc 放弃。',
          '运行 pnpm blender:package 生成 addons 扩展包并在 Blender 5.2 LTS 中启用，即可双向同步机位与参考模型。',
        ],
      },
      {
        title: '在 Web 项目中集成 @saier/* 开源运行时',
        summary: '核心光栅管线与 Pixi 显示层完全解耦，可在任意前端项目中嵌入轻量画板或无头笔迹回放引擎。',
        steps: [
          '使用 pnpm add saier 安装默认运行时（或按需引入 @saier/core、@saier/pixi、@saier/vue）。',
          '通过 createPainter({ view, size }) 初始化画板实例，即可获得压感笔刷、图层栈与瓦片级撤销重做。',
          '结合 saier.stroke-log.v1 笔迹日志与 .saierbrush / .myb 笔刷预设规范，可自定义教学回放与笔刷市场能力。',
        ],
      },
    ],
    customShowcase: 'saier-studio',
  },
  cook: {
    slug: 'cook',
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
}

export const CURATED_APP_LANDING_SLUGS = Object.keys(APP_LANDINGS) as readonly string[]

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
  const androidApkUrl = read(keys.androidApkUrl)
  const macosDmgUrl = read(keys.macosDmgUrl)
  const windowsInstallerUrl = read(keys.windowsInstallerUrl)
  const linuxPackageUrl = read(keys.linuxPackageUrl)

  if (!iosAppStoreUrl && !iosTestFlightUrl && !androidApkUrl && !macosDmgUrl && !windowsInstallerUrl && !linuxPackageUrl)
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
    ...(macosDmgUrl ? { macos: { dmgUrl: macosDmgUrl } } : {}),
    ...(windowsInstallerUrl ? { windows: { installerUrl: windowsInstallerUrl } } : {}),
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
