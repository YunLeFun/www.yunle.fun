import type { Plugin } from 'vite'
import { join } from 'node:path'
import process from 'node:process'
import yaml from '@rollup/plugin-yaml'
import { inlineHomeStyles } from './scripts/lib/inline-home-styles'
import { CURATED_PRODUCT_SLUGS } from './shared/config/products'
import { publicPages } from './shared/public-pages'

const DEFAULT_APPS_PLATFORM_API_URL = 'https://api.yunle.fun'
const DEFAULT_AUTH_ORIGIN = 'https://auth.yunle.fun'
const PRECONNECT_API_ORIGIN = (process.env.NUXT_PUBLIC_FINANCE_ORIGIN || DEFAULT_APPS_PLATFORM_API_URL).trim().replace(/\/+$/, '')
const PRECONNECT_AUTH_ORIGIN = (process.env.NUXT_PUBLIC_AUTH_ORIGIN || DEFAULT_AUTH_ORIGIN).trim().replace(/\/+$/, '')
const STATIC_PRECONNECT_LINKS = [
  ...(PRECONNECT_API_ORIGIN.startsWith('https://') ? [{ key: 'preconnect-api', rel: 'preconnect' as const, href: PRECONNECT_API_ORIGIN, crossorigin: '' as const }] : []),
  ...(PRECONNECT_AUTH_ORIGIN.startsWith('https://') ? [{ key: 'preconnect-auth', rel: 'preconnect' as const, href: PRECONNECT_AUTH_ORIGIN, crossorigin: '' as const }] : []),
]
const COOKIE_SESSION_ENABLED = process.env.NUXT_PUBLIC_COOKIE_SESSION !== 'false'
const PROTECTED_BOOTSTRAP_SCRIPT = `(()=>{try{var p=location.pathname.replace(/\\/+$/,'')||'/';if(['/wallet','/profile','/clouds','/settings','/account-status','/feed','/home','/recent','/reports','/workshops','/accounts'].some(function(r){return p===r||p.indexOf(r+'/')===0})){window.__YLF_BOOTSTRAP_PROMISE__=fetch('/api/session/bootstrap',{method:'POST',credentials:'same-origin'}).then(function(r){return r.status===200?r.json():null}).catch(function(){return null})}}catch(e){}})()`
const EDGEONE_ACCOUNT_CLIENT_SHELL_ROUTES = [
  '/profile',
  '/profile/apps',
  '/profile/apps/new',
  '/clouds',
  '/settings',
  '/account-status',
  '/feed',
  '/home',
  '/recent',
  '/accounts',
  '/workshops',
  '/reports',
] as const
const EDGEONE_ACCOUNT_CLIENT_SHELL_RULES = Object.fromEntries(
  EDGEONE_ACCOUNT_CLIENT_SHELL_ROUTES.map(route => [
    route,
    { prerender: true, ssr: false },
  ]),
)
const CURATED_APP_LANDING_ROUTE_RULES = Object.fromEntries(
  CURATED_PRODUCT_SLUGS.flatMap(slug => [
    [
      `/apps/${slug}`,
      {
        ssr: true,
        headers: {
          // SSR runs session.server.ts per request; never allow shared CDN caching of session-aware HTML.
          'cache-control': 'private, no-store',
        },
      },
    ],
    [
      `/apps/${slug}/changelog`,
      {
        ssr: true,
        headers: {
          'cache-control': 'private, no-store',
        },
      },
    ],
  ]),
)

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: [
    '@nuxt/eslint',
    // UI 必须先于 MDC 注册，让带完整排版主题的 Prose* 组件接管 Markdown 标签。
    // 若顺序反过来，MDC 自带的无样式组件会抢先注册，文档标题/列表/表格退化为浏览器默认样式。
    '@nuxt/ui',
    // 业务 UI 使用本地 reka-ui 组件；图标由独立的 Nuxt Icon 提供。
    '@nuxt/icon',
    // Markdown 渲染（替代 @nuxt/content，见 docs/nuxt-content-removal.md）
    '@nuxtjs/mdc',
    '@vueuse/nuxt',
    // 持久会话：用 nuxt-auth-utils 封 sealed httpOnly cookie 保存 OIDC 会话令牌
    'nuxt-auth-utils',
    // '@nuxtjs/i18n', // 暂时禁用国际化，未来重新启用
  ],

  // Hybrid 渲染：默认 SSR。公开内容页（首页/文档/博客/定价/更新日志/开发者）走预渲染拿 SEO 与首屏；
  // 普通登录表单同样预渲染，认证回调和账号数据页保留 client-only 壳。各类策略都在 routeRules 声明。
  ssr: true,

  // shadcn-vue 组件由业务代码显式导入；避免 Nuxt 把目录中的 barrel 与同名 Vue 文件重复注册。
  components: {
    dirs: [{
      path: '~/components',
      pathPrefix: true,
      ignore: ['ui/**'],
    }],
  },

  devtools: {
    enabled: process.env.NODE_ENV === 'development',
  },

  app: {
    head: {
      link: STATIC_PRECONNECT_LINKS,
      script: COOKIE_SESSION_ENABLED ? [{ innerHTML: PROTECTED_BOOTSTRAP_SCRIPT }] : [],
    },
  },

  css: ['~/assets/css/main.css'],

  colorMode: {
    classSuffix: '',
    fallback: 'light',
    preference: 'system',
  },

  // 当前 content/ 公开内容没有代码块；关闭 MDC 的 Shiki 高亮器，避免为普通内容页加载 wasm/语言包。
  mdc: {
    highlight: false,
  },

  ui: {
    fonts: false,
    experimental: {
      // 业务界面使用本地 reka-ui 组件，Nuxt UI 只负责渲染 Markdown Prose。
      // 只为 Prose 内部依赖的组件生成主题类，避免把整套未使用组件的 ~120KB 样式打进全站入口 CSS。
      componentDetection: ['Accordion', 'Badge', 'Button', 'Collapsible', 'Icon', 'Kbd', 'Link', 'Tabs'],
    },
  },

  runtimeConfig: {
    publicContentApiUrl: process.env.NUXT_PUBLIC_CONTENT_API_URL || 'https://admin.yunle.fun/api/public-content',
    // 主 API 的应用目录；官网不再直读已设为 ADMINONLY 的应用/工坊集合。
    appsPlatformApiUrl: process.env.NUXT_APPS_PLATFORM_API_URL || DEFAULT_APPS_PLATFORM_API_URL,
    // 领取页服务端只用它把可信来源 IP 签成短时匿名凭证；必须与 account-api 配置一致。
    rewardClaimRateTicketSecret: process.env.NUXT_REWARD_CLAIM_RATE_TICKET_SECRET || '',
    // Nuxt 在运行时从 NUXT_APP_SECRET 读取内置的私有 appSecret。
    // nuxt-auth-utils sealed httpOnly cookie 会话，显式收口 cookie flags。
    session: {
      name: 'ylf_session',
      maxAge: 60 * 60 * 24 * 30, // 30 天持久会话（cookie 过期即需重新登录）
      cookie: {
        // httpOnly / secure(prod) / path='/' 为 nuxt-auth-utils 默认；
        // SameSite=Lax 缓解 CSRF，且兼容 OAuth 跳回（Strict 会丢首跳 cookie）。
        sameSite: 'lax',
      },
    },
    public: {
      contactWriter: process.env.NUXT_PUBLIC_CONTACT_WRITER || 'postgres',
      smsRegistrationEnabled: false,
      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || 'https://www.yunle.fun',
      apiBaseUrl: process.env.NUXT_PUBLIC_API_BASE_URL || 'http://localhost:3000',
      authOrigin: process.env.NUXT_PUBLIC_AUTH_ORIGIN || 'https://auth.yunle.fun',
      authClientId: process.env.NUXT_PUBLIC_AUTH_CLIENT_ID || 'www-web',
      financeOrigin: process.env.NUXT_PUBLIC_FINANCE_ORIGIN || 'https://api.yunle.fun',
      githubClientId: process.env.NUXT_PUBLIC_GITHUB_CLIENT_ID || '',
      // Cookie 会话总开关：默认 true，将刷新令牌封进 httpOnly cookie（SSR/重刷恢复会话）。
      cookieSession: COOKIE_SESSION_ENABLED,
      enableWechatCheckoutRouting: process.env.NUXT_PUBLIC_ENABLE_WECHAT_CHECKOUT_ROUTING === 'true',
      enableH5Pay: process.env.NUXT_PUBLIC_ENABLE_H5_PAY === 'true',
      todoAndroidApkUrl: process.env.NUXT_PUBLIC_TODO_ANDROID_APK_URL || '',
      todoIosAppStoreUrl: process.env.NUXT_PUBLIC_TODO_IOS_APP_STORE_URL || '',
      todoIosTestFlightUrl: process.env.NUXT_PUBLIC_TODO_IOS_TESTFLIGHT_URL || '',
      todoMacosAppStoreUrl: process.env.NUXT_PUBLIC_TODO_MACOS_APP_STORE_URL || '',
      todoMacosDmgUrl: process.env.NUXT_PUBLIC_TODO_MACOS_DMG_URL || '',
      todoWindowsStoreUrl: process.env.NUXT_PUBLIC_TODO_WINDOWS_STORE_URL || '',
      todoWindowsInstallerUrl: process.env.NUXT_PUBLIC_TODO_WINDOWS_INSTALLER_URL || '',
      saierMacosDmgUrl: process.env.NUXT_PUBLIC_SAIER_MACOS_DMG_URL || '',
      saierWindowsInstallerUrl: process.env.NUXT_PUBLIC_SAIER_WINDOWS_INSTALLER_URL || '',
      yunmerchIosAppStoreUrl: process.env.NUXT_PUBLIC_YUNMERCH_IOS_APP_STORE_URL || '',
      yunmerchIosTestFlightUrl: process.env.NUXT_PUBLIC_YUNMERCH_IOS_TESTFLIGHT_URL || '',
      yunmerchMacosAppStoreUrl: process.env.NUXT_PUBLIC_YUNMERCH_MACOS_APP_STORE_URL || '',
      yunmerchMacosDmgUrl: process.env.NUXT_PUBLIC_YUNMERCH_MACOS_DMG_URL || '',
      yunmerchWindowsStoreUrl: process.env.NUXT_PUBLIC_YUNMERCH_WINDOWS_STORE_URL || '',
      yunmerchWindowsInstallerUrl: process.env.NUXT_PUBLIC_YUNMERCH_WINDOWS_INSTALLER_URL || '',
      cookAndroidApkUrl: process.env.NUXT_PUBLIC_COOK_ANDROID_APK_URL || '',
      cookIosAppStoreUrl: process.env.NUXT_PUBLIC_COOK_IOS_APP_STORE_URL || '',
      cookIosTestFlightUrl: process.env.NUXT_PUBLIC_COOK_IOS_TESTFLIGHT_URL || '',
      lifeAndroidApkUrl: process.env.NUXT_PUBLIC_LIFE_ANDROID_APK_URL || '',
      lifeIosAppStoreUrl: process.env.NUXT_PUBLIC_LIFE_IOS_APP_STORE_URL || '',
      lifeIosTestFlightUrl: process.env.NUXT_PUBLIC_LIFE_IOS_TESTFLIGHT_URL || '',
      yunboxMacosDmgUrl: process.env.NUXT_PUBLIC_YUNBOX_MACOS_DMG_URL || '',
      yunboxWindowsInstallerUrl: process.env.NUXT_PUBLIC_YUNBOX_WINDOWS_INSTALLER_URL || '',
    },
  },

  routeRules: {
    '/auth/github': { prerender: true, ssr: false },
    '/auth/callback': {
      prerender: true,
      ssr: false,
      headers: {
        'cache-control': 'no-store',
        'referrer-policy': 'no-referrer',
        'x-robots-tag': 'noindex, nofollow, noarchive',
      },
    },
    '/docs': { redirect: '/docs/getting-started' },
    // 开发者文档已迁至 docs.yunle.fun（见 docs/nuxt-content-removal.md）
    '/docs/developer': { redirect: 'https://docs.yunle.fun' },
    '/docs/developer/cloudbase-codebuddy': { redirect: 'https://docs.yunle.fun/guide/cloudbase-codebuddy' },
    '/docs/getting-started/writing-guide': { redirect: 'https://docs.yunle.fun/guide/configuration' },

    // ── 渲染策略（hybrid）──
    // 公开内容页：构建期预渲染（静态 HTML），SEO + 首屏最佳。
    // 注：nuxt build（node-server 预设）的预渲染基线内存高于 nuxt generate，会撞 EdgeOne 构建机默认 ~2GB Node 堆；
    // 已在 package.json build 脚本调高 --max-old-space-size + 下方 crawlLinks:false 限定路由集来避免 OOM。
    '/': { prerender: true },
    '/pricing': { prerender: true },
    '/blog': { prerender: true },
    '/blog/**': { prerender: true },
    '/docs/**': { prerender: true },
    '/changelog': { prerender: true },
    '/developer': { prerender: true },
    '/apps': {
      prerender: true,
      headers: {
        'cache-control': 'public, max-age=0, must-revalidate',
      },
    },
    '/download': { prerender: true },
    // 固定账号 / 数据页：预渲染 client-only 壳，确保 EdgeOne 输出客户端入口脚本。
    // OIDC 登录态只在客户端恢复；静态壳不包含用户数据，可以安全复用。
    '/profile/apps/**': {
      ssr: true,
      headers: {
        'cache-control': 'private, no-store',
        'x-robots-tag': 'noindex, nofollow',
      },
    },
    ...EDGEONE_ACCOUNT_CLIENT_SHELL_RULES,
    // 钱包页预渲染完整静态壳（不含用户数据），首帧零等待呈现页头与骨架，会话在挂载后恢复。
    '/wallet': { prerender: true },
    // 固定预渲染壳使用 URL fragment 携带领取 token：静态托管可直接服务，
    // 且 fragment 不会进入服务器访问日志或 Referer。
    '/claim': {
      prerender: true,
      ssr: false,
      headers: {
        'cache-control': 'no-store',
        'referrer-policy': 'no-referrer',
        'x-robots-tag': 'noindex, nofollow, noarchive',
      },
    },
    // EdgeOne 的 Nuxt SSR 适配器不会为动态 client-only 页面注入客户端入口；
    // 登录表单可直接预渲染；来路参数与已有会话在接管后处理。
    '/login': { prerender: true },
    // 其他固定认证入口预渲染 SPA 壳，保留客户端模块与各自的回调流程。
    '/signup': { prerender: true, ssr: false },
    '/link': { prerender: true, ssr: false },
    '/auth/**': { ssr: false },
    '/privacy': { redirect: { to: '/docs/privacy-policy', statusCode: 301 } },
    ...CURATED_APP_LANDING_ROUTE_RULES,
    // 动态应用路由无法枚举预渲染；保留 SSR 加载壳，数据仍在 SSR / 会话就绪后读取。
    // 旧路径（/explore、/products/*、/app/*、/apps/download、/apps/new、/apps/:slug/edit、别名）
    // 统一由 server/middleware/canonical-app-routes.ts 与 app/middleware/canonical-app-routes.global.ts 保参重定向。
    '/apps/**': {
      ssr: true,
      headers: {
        'cache-control': 'private, no-store',
      },
    },
    // 公开用户主页：SSR（SEO / 分享 OG），数据经 server route 代理 getProfile；关系 / 应用等客户端补
    '/workshops/**': { ssr: false, headers: { 'cache-control': 'private, no-store' } },
    '/u/**': { ssr: true },
    '/test/**': { ssr: false },

    '/_nuxt/**': {
      headers: {
        'cache-control': 'public, max-age=31536000, immutable',
      },
    },
    '/fonts/**': {
      headers: {
        'cache-control': 'public, max-age=31536000, immutable',
      },
    },
    '/app-icons/**': {
      headers: {
        'cache-control': 'public, max-age=31536000, stale-while-revalidate=86400',
      },
    },
    '/favicon.ico': {
      headers: {
        'cache-control': 'public, max-age=31536000, stale-while-revalidate=86400',
      },
    },
    '/sw.js': {
      headers: {
        'cache-control': 'public, max-age=0, must-revalidate',
      },
    },
    '/ylf-logo.svg': {
      headers: {
        'cache-control': 'public, max-age=31536000, stale-while-revalidate=86400',
      },
    },
    '/ylf.svg': {
      headers: {
        'cache-control': 'public, max-age=31536000, stale-while-revalidate=86400',
      },
    },
  },

  experimental: {
    defaults: {
      nuxtLink: {
        // 关闭「视口可见即预取」避免首屏批量预取，保留「悬停/聚焦即预取」让导航接近瞬时
        prefetchOn: { visibility: false, interaction: true },
      },
    },
    payloadExtraction: true,
  },

  compatibilityDate: 'latest',

  nitro: {
    hooks: {
      'prerender:generate': async (route, nitro) => {
        if (route.route === '/' && route.contents && !route.error)
          route.contents = await inlineHomeStyles(route.contents, join(nitro.options.buildDir, 'dist/client'))
      },
    },
    compressPublicAssets: {
      brotli: true,
      gzip: true,
    },
    prerender: {
      // 显式列出内容页 + 关 crawlLinks（不爬 /profile/apps/:slug/edit、/wallet 等动态或账号页），配合 build 脚本调高的 Node 堆避免预渲染 OOM。
      crawlLinks: false,
      routes: [...publicPages, '/login', '/signup', '/link', '/claim', '/auth/github', '/auth/callback', '/wallet', ...EDGEONE_ACCOUNT_CLIENT_SHELL_ROUTES],
      failOnError: false,
    },
  },

  vite: {
    // 落地页数据（content/*.yml）直接 import，无需 @nuxt/content（见 docs/nuxt-content-removal.md）
    // cast：@rollup/plugin-yaml 与 vite 内置 rollup 版本不同，类型不兼容（运行时无碍）
    plugins: [yaml() as unknown as Plugin],
    server: {
      allowedHosts: true,
    },
  },

  // 默认排除 /test/* 调试页面（如支付测试页），避免随生产构建上线。
  // 本地调试时用 `ENABLE_TEST_PAGES=true pnpm dev` 显式开启。
  // 注意：旧的 `ignore: ['pages/test/**']` 在 nuxt generate 下不可靠，故改用 pages:extend 钩子确定性移除。
  hooks: {
    'pages:extend': (pages) => {
      if (process.env.ENABLE_TEST_PAGES === 'true')
        return
      const removeTestPages = (list: typeof pages) => {
        for (let i = list.length - 1; i >= 0; i--) {
          const page = list[i]
          if (!page)
            continue
          if (page.path.startsWith('/test'))
            list.splice(i, 1)
          else if (page.children?.length)
            removeTestPages(page.children)
        }
      }
      removeTestPages(pages)
    },
    'vite:extendConfig': (config, { isClient }) => {
      const mutableConfig = config as { dev?: typeof config.dev, build?: NonNullable<typeof config.build> }
      // Nuxt 4.7 injects the legacy CSS flag for both builds. Preserve explicit Vite settings.
      if (config.css?.devSourcemap !== undefined) {
        mutableConfig.dev ??= {}
        const maps = mutableConfig.dev.sourcemap
        if (typeof maps !== 'boolean')
          mutableConfig.dev.sourcemap = { css: config.css.devSourcemap, ...maps }
        delete config.css.devSourcemap
      }

      if (!isClient)
        return
      mutableConfig.build ??= {}
      mutableConfig.build.rolldownOptions ??= {}
      const output = mutableConfig.build.rolldownOptions.output
      const codeSplitting = {
        groups: [
          {
            name: 'framework',
            tags: ['$initial'] as ['$initial'],
            test: /node_modules\//,
            priority: 30,
          },
          {
            name: 'app-common',
            tags: ['$initial'] as ['$initial'],
            priority: 20,
          },
          // Keep the HTML parser in the lazy Markdown path, separate from remark and YAML.
          {
            name: 'markdown-html',
            test: /node_modules\/parse5\//,
            priority: 16,
          },
          {
            name: 'reka-ui',
            test: /node_modules\/reka-ui\//,
            priority: 15,
          },
          {
            name: 'lucide-icons',
            test: /node_modules\/@lucide\/vue\//,
            priority: 14,
          },
          {
            name: 'yunlefun-kit',
            test: /node_modules\/@yunlefun\//,
            priority: 13,
          },
          {
            name: 'ui-primitives',
            test: /\/app\/components\/ui\//,
            priority: 12,
          },
        ],
      }
      if (Array.isArray(output)) {
        for (const entry of output)
          entry.codeSplitting = codeSplitting
      }
      else {
        mutableConfig.build.rolldownOptions.output = {
          ...output,
          codeSplitting,
        }
      }
    },
  },

  auth: {
    loadStrategy: 'none',
  },

  eslint: {
    config: {
      standalone: false,
      nuxt: {
        sortConfigKeys: true,
      },
    },
  },

  icon: {
    // 全局 client bundle 随 <Icon> 进入每个页面的入口 chunk，只放下面手动列出的图标；
    // 其余图标由 modules/icon-colocation.ts 随引用它的模块（或渲染 Markdown 的页面）按需打包。
    clientBundle: {
      // Nuxt UI Prose 与本地 reka-ui 组件有源码扫描无法发现的内部默认图标。
      icons: [
        'lucide:hash',
        'lucide:menu',
        'lucide:moon',
        'lucide:sun',
      ],
      scan: {
        // 只扫描 Markdown 正文：它经 MDC 在运行时渲染，图标交给 icon-colocation 挂到 MDCRenderer 页面。
        globInclude: ['content/**/*.md'],
      },
      sizeLimitKb: 128,
    },
    // SVG 模式避免 CSS 模式在客户端水合时遍历整份 document.styleSheets 查重，也省去内联大段 data:image/svg+xml 规则。
    mode: 'svg',
    provider: 'none',
  },

  // i18n 配置暂时禁用，未来重新启用时取消注释
  // i18n: {
  //   locales: [
  //     { code: 'zh-CN', iso: 'zh-CN', name: '简体中文', file: 'zh-CN.json' },
  //     { code: 'en', iso: 'en-US', name: 'English', file: 'en.json' },
  //   ],
  //   defaultLocale: 'zh-CN',
  //   strategy: 'no_prefix',
  //   detectBrowserLanguage: { useCookie: true, redirectOn: 'root' },
  //   langDir: 'locales',
  // },
})
