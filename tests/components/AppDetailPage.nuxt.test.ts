// @vitest-environment nuxt
import type { Ref } from 'vue'
import type { AppRecord } from '../../app/types/app'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref, watch } from 'vue'
import AppDetailPage from '../../app/components/apps/AppDetailPage.vue'

const h = vi.hoisted(() => ({
  route: {
    path: '/apps/ai-sfc',
    params: { slug: 'ai-sfc' } as Record<string, string>,
    query: {} as Record<string, string>,
    hash: '',
  },
  user: undefined as unknown as Ref<{ id: string, login?: string } | null>,
  ssrApp: undefined as unknown as Ref<AppRecord | null>,
  windowsRelease: undefined as unknown as Ref<{ version: string } | null>,
  releaseManifest: undefined as unknown as Ref<Record<string, unknown> | null>,
  getAppBySlug: vi.fn(),
  deleteApp: vi.fn(),
  getOfficialApps: vi.fn(),
  getAppSupport: vi.fn(),
  tip: vi.fn(),
  getRelation: vi.fn(),
  toastAdd: vi.fn(),
  getCachedPublicProfileDirect: vi.fn(),
}))

mockNuxtImport('useRoute', () => () => h.route)
mockNuxtImport('useAsyncData', () => (key: unknown) => {
  const resolved = typeof key === 'function' ? String((key as () => unknown)()) : String(key ?? '')
  if (resolved === 'todo-windows-release')
    return { data: h.windowsRelease }
  if (resolved.startsWith('app-release:'))
    return { data: h.releaseManifest }
  return { data: h.ssrApp }
})
mockNuxtImport('useTcbAuth', () => () => ({ user: h.user }))
mockNuxtImport('useApps', () => () => ({ getAppBySlug: h.getAppBySlug, deleteApp: h.deleteApp }))
mockNuxtImport('usePublicApps', () => () => ({ getOfficialApps: h.getOfficialApps }))
mockNuxtImport('useAppTips', () => () => ({ getAppSupport: h.getAppSupport, tip: h.tip }))
mockNuxtImport('useFollow', () => () => ({ getRelation: h.getRelation, follow: vi.fn(), unfollow: vi.fn() }))
mockNuxtImport('useAppToast', () => () => ({ add: h.toastAdd }))
mockNuxtImport('onUserSession', () => (fn: () => void) => {
  if (h.user.value) {
    fn()
    return
  }
  const stop = watch(() => h.user.value?.id, (id) => {
    if (id) {
      stop()
      fn()
    }
  })
})

vi.mock('../../app/utils/public-profile-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../app/utils/public-profile-client')>()
  return {
    ...actual,
    getCachedPublicProfileDirect: (...args: unknown[]) => h.getCachedPublicProfileDirect(...args),
  }
})

const aiSfcApp: AppRecord = {
  _id: 'fe3ccc816a2707ba000970e20109874a',
  marketShortName: 'ai-sfc',
  ownerUid: 'owner-uid-1',
  ownerId: 'owner-uid-1',
  ownerLogin: 'YunYouJun',
  name: 'AI 春联',
  slug: 'ai-sfc',
  description: 'AI 春联生成器，让 AI 帮你写春联',
  githubRepo: 'YunYouJun/ai-sfc',
  websiteUrl: 'https://ai-sfc.yunle.fun/',
  privacyPolicyUrl: 'https://apps.yunle.fun/privacy',
  supportUrl: 'https://support.yunle.fun/',
  backupUrl: '',
  logo: 'https://ai-sfc.yunle.fun/brand/ai-sfc-logo-256.png',
  emoji: '🧧',
  themeColor: '#ff4444',
  category: '应用',
  tags: [],
  accessMode: 'public',
  isPublic: true,
  audience: 'public',
  isOfficial: true,
  publicationStatus: 'published',
  status: 'approved',
  createdAt: 1780942778261,
  updatedAt: 1786219250579,
} as AppRecord

function mountDetailPage() {
  return mountSuspended(AppDetailPage, {
    global: {
      stubs: {
        AppContainer: { template: '<div><slot /></div>' },
        MemberAvatar: { props: ['alt'], template: '<span data-testid="creator-avatar">{{ alt }}</span>' },
        FollowButton: { props: ['targetId'], template: '<button type="button" data-testid="follow-creator" :data-target-id="targetId">关注</button>' },
        AppDiscoveryCard: { props: ['app'], template: '<article data-testid="related-card">{{ app.name }}</article>' },
        AppModal: { props: ['open'], template: '<div v-if="open" data-testid="delete-modal"><slot name="content" /></div>' },
        AppSeparator: { template: '<hr>' },
      },
    },
  })
}

describe('appDetailPage', () => {
  beforeEach(() => {
    vi.useRealTimers()
    h.route.path = '/apps/ai-sfc'
    h.route.params = { slug: 'ai-sfc' }
    h.route.query = {}
    h.user = ref(null)
    h.ssrApp = ref(null)
    h.windowsRelease = ref(null)
    h.releaseManifest = ref(null)
    h.getAppBySlug.mockReset().mockResolvedValue(aiSfcApp)
    h.deleteApp.mockReset().mockResolvedValue(undefined)
    h.getOfficialApps.mockReset().mockResolvedValue([
      aiSfcApp,
      { ...aiSfcApp, _id: 'pixi', slug: 'pixi-painter', name: 'Pixi Painter' },
    ])
    h.getAppSupport.mockReset().mockResolvedValue({
      appId: aiSfcApp._id,
      totalCoins: 12,
      supporterCount: 5,
      tipCount: 8,
      tippedByMe: false,
      myCoins: 0,
    })
    h.tip.mockReset()
    h.getRelation.mockReset().mockResolvedValue({ isFollowing: false, isFollowedBy: false })
    h.toastAdd.mockReset()
    h.getCachedPublicProfileDirect.mockReset().mockResolvedValue({
      userId: 'owner-uid-1',
      login: 'YunYouJun',
      nickname: '云游君',
      avatar: null,
      description: '',
      followersCount: 10,
      followingCount: 1,
      hideFollowers: false,
      hideFollowing: false,
      notifyOnFollow: true,
      isMember: true,
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders shimmer skeletons instead of a spinner while loading', async () => {
    let resolveApp!: (value: AppRecord | null) => void
    h.getAppBySlug.mockReturnValue(new Promise<AppRecord | null>((resolve) => {
      resolveApp = resolve
    }))

    const wrapper = await mountDetailPage()

    expect(wrapper.findAll('.ylf-shimmer').length).toBeGreaterThan(0)
    expect(wrapper.find('.animate-spin').exists()).toBe(false)

    resolveApp(aiSfcApp)
    await flushPromises()
  })

  it('renders frameless ai-sfc showcase hero, links, inline SSO note, hero tip count, creator attribution, and explore back link', async () => {
    const wrapper = await mountDetailPage()
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('AI 春联')
    expect(wrapper.text()).toContain('灵感智能 · 官方 · 精选')
    expect(wrapper.text()).toContain('生成上联、下联和横批')
    expect(wrapper.get('#usage-question').text()).toContain('春联')
    expect(wrapper.get('a[href="/apps/everything-generator"]').text()).toContain('万物生成器')
    expect(wrapper.text()).toContain('支持云乐坊统一账号，一次登录即可在各应用间通行')
    expect(wrapper.text()).toContain('@YunYouJun')
    expect(wrapper.text()).toContain('12 云币')
    expect(wrapper.text()).toContain('5 位支持者')
    expect(wrapper.get('.app-detail-hero__meta').text()).toContain('更新于')
    expect(wrapper.find('.app-detail-hero__release').exists()).toBe(false)
    const more = wrapper.get('.app-detail-hero details')
    expect(more.attributes('open')).toBeUndefined()
    expect(more.get('summary').attributes('aria-label')).toBe('更多操作')
    expect(more.text()).toContain('投币')
    expect(more.text()).toContain('分享链接')
    expect(more.get('a[href="https://github.com/YunYouJun/ai-sfc"]').attributes('rel')).toContain('noopener')
    expect(wrapper.text()).not.toContain('可见范围')

    const launchLink = wrapper.get('a[href="https://ai-sfc.yunle.fun/"]')
    expect(launchLink.text()).toContain('打开应用')

    const backLink = wrapper.get('a[href="/apps"]')
    expect(backLink.text()).toContain('浏览应用')
    expect(wrapper.find('a[href="/profile/apps"]').exists()).toBe(false)

    expect(wrapper.findAll('[data-testid="related-card"]').map(node => node.text())).toEqual(['Pixi Painter'])
  })

  it('uses the catalog login for the profile and both author links, independent of the repository', async () => {
    h.ssrApp.value = { ...aiSfcApp, ownerUid: undefined, ownerId: undefined, ownerLogin: 'new-author' }
    h.getCachedPublicProfileDirect.mockResolvedValue({ userId: 'author-id', login: 'new-author', nickname: '新作者' })

    const wrapper = await mountDetailPage()
    await flushPromises()

    expect(h.getCachedPublicProfileDirect).toHaveBeenCalledExactlyOnceWith({ login: 'new-author' }, expect.anything())
    expect(wrapper.get('.app-detail-hero a[href="/u/new-author"]').text()).toBe('@new-author')
    expect(wrapper.get('[aria-labelledby="creator-title"] a[href="/u/new-author"]').text()).toContain('新作者')
    expect(wrapper.get('[data-testid="follow-creator"]').attributes('data-target-id')).toBe('author-id')
  })

  it('keeps the creator handle separate from the shared display label', async () => {
    h.ssrApp.value = { ...aiSfcApp, ownerLogin: 'new-author' }
    h.getCachedPublicProfileDirect.mockResolvedValue({ userId: 'author-id', login: 'new-author', nickname: '13800001234' })
    const wrapper = await mountDetailPage()
    await flushPromises()
    const identity = wrapper.get('[aria-labelledby="creator-title"] a[href="/u/new-author"]')
    expect(identity.text()).toContain('云乐坊账号')
    expect(identity.text()).toContain('@new-author')
    expect(identity.text()).not.toContain('13800001234')
  })

  it('shows not-found state with explore CTA when app is missing', async () => {
    vi.useFakeTimers()
    h.getAppBySlug.mockResolvedValue(null)

    const wrapper = await mountDetailPage()
    await vi.runAllTimersAsync()
    await flushPromises()

    expect(wrapper.text()).toContain('找不到这个应用')
    expect(wrapper.get('a[href="/apps"]').exists()).toBe(true)
  })

  it('shows retryable error state when loading fails', async () => {
    h.getAppBySlug.mockRejectedValue(new Error('network down'))

    const wrapper = await mountDetailPage()
    await flushPromises()

    expect(wrapper.text()).toContain('应用信息暂时走散了')
    expect(wrapper.text()).not.toContain('找不到这个应用')

    h.getAppBySlug.mockResolvedValueOnce(aiSfcApp)
    await wrapper.findAll('button').find(btn => btn.text().includes('重新加载'))!.trigger('click')
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('AI 春联')
  })

  it('shows owner icon controls and disables self-tipping using ownerUid', async () => {
    const ownerOnlyApp: AppRecord = {
      ...aiSfcApp,
      ownerId: undefined,
      ownerUid: 'owner-uid-1',
    }
    h.getAppBySlug.mockResolvedValue(ownerOnlyApp)
    h.user.value = { id: 'owner-uid-1', login: 'YunYouJun' }

    const wrapper = await mountDetailPage()
    await flushPromises()

    expect(wrapper.get('a[href="/u/yunyoujun/apps/ai-sfc/edit"]').attributes('aria-label')).toBe('编辑应用')
    expect(wrapper.find('button[aria-label="下架应用"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('这是你的应用')
    expect(wrapper.find('[data-testid="follow-creator"]').exists()).toBe(false)
  })

  it('skips duplicate getAppBySlug requests when SSR already hydrated the app', async () => {
    h.ssrApp.value = aiSfcApp

    const wrapper = await mountDetailPage()
    await flushPromises()

    expect(h.getAppBySlug).not.toHaveBeenCalled()
    expect(wrapper.get('h1').text()).toBe('AI 春联')
  })

  it('renders the curated official todo landing fallback with multi-platform clients and guides', async () => {
    h.route.path = '/apps/todo'
    h.route.params = { slug: 'todo' }
    h.getAppBySlug.mockResolvedValue(null)

    const wrapper = await mountDetailPage()
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('云待办')
    expect(wrapper.text()).toContain('客户端下载')
    expect(wrapper.get('a[href="https://testflight.apple.com/join/5hP2TQn8"]').text()).toContain('TestFlight')
    expect(wrapper.find('[data-platform="web"]').exists()).toBe(true)
    expect(wrapper.find('[data-platform="ios"]').exists()).toBe(true)
    expect(wrapper.find('[data-platform="android"]').exists()).toBe(true)
    expect(wrapper.get('#downloads [data-platform="macos"] a').attributes('href'))
      .toBe('https://github.com/YunLeFun/todo/releases/download/macos-v1.0.6/YunTodo-macOS-universal.dmg')
    const windows = wrapper.get('#downloads [data-platform="windows"]')
    expect(windows.get('a[href$="/yuntodo-windows-x64.zip"]').text()).toContain('x64')
    expect(windows.get('a[href$="/yuntodo-windows-arm64.zip"]').text()).toContain('ARM64')
    expect(windows.text()).toContain('v0.3.11')
    h.windowsRelease.value = { version: '0.4.10' }
    await flushPromises()
    expect(windows.text()).toContain('v0.4.10')
    for (const arch of ['x64', 'arm64']) {
      expect(windows.get(`a[href$="/yuntodo-windows-${arch}.zip"]`).attributes('href'))
        .toBe(`https://github.com/YunLeFun/todo/releases/download/windows-v0.4.10/yuntodo-windows-${arch}.zip`)
    }
    expect(wrapper.get('[data-platform="android"] a[href$="/yunle-todo.apk"]').text()).toContain('APK')
    expect(wrapper.text()).toContain('全端体验一览')
    expect(wrapper.text()).toContain('使用说明')
    expect(wrapper.text()).not.toContain('找不到这个应用')
    expect(wrapper.get('a[href="https://todo.yunle.fun/"]').text()).toContain('打开云待办')
    expect(wrapper.find('a[href="https://github.com/YunLeFun/todo/releases"]').exists()).toBe(true)
    expect(wrapper.find('a[href="https://docs.yunle.fun/apps/todo"]').exists()).toBe(true)
    expect(h.getAppSupport).not.toHaveBeenCalled()
    expect(h.getAppBySlug).toHaveBeenCalledTimes(1)

    // Interactive web demo checklist toggles live without mutating layout.
    const demoTasks = wrapper.findAll('[data-testid="todo-demo-task"]')
    expect(demoTasks).toHaveLength(3)
    expect(wrapper.text()).toContain('已完成 1 / 3')
    await demoTasks[1]!.trigger('click')
    expect(wrapper.text()).toContain('已完成 2 / 3')

    // All 4 showcase panels stay mounted in the grid to prevent icon remount flicker and height jump.
    const tabs = wrapper.findAll('[role="tab"]')
    const panels = wrapper.findAll('[role="tabpanel"]')
    expect(tabs).toHaveLength(4)
    expect(panels).toHaveLength(4)
    expect(tabs[0]!.attributes('aria-selected')).toBe('true')
    expect(panels[0]!.attributes('aria-hidden')).toBe('false')
    expect(panels[1]!.attributes('aria-hidden')).toBe('true')

    await tabs[1]!.trigger('click')
    expect(tabs[0]!.attributes('aria-selected')).toBe('false')
    expect(tabs[1]!.attributes('aria-selected')).toBe('true')
    expect(panels[0]!.attributes('aria-hidden')).toBe('true')
    expect(panels[1]!.attributes('aria-hidden')).toBe('false')
  })

  it('renders the curated official saier landing fallback with desktop clients and interactive showcase', async () => {
    h.route.path = '/apps/saier'
    h.route.params = { slug: 'saier' }
    h.getAppBySlug.mockResolvedValue(null)

    const wrapper = await mountDetailPage()
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('云绘')
    expect(wrapper.text()).toContain('客户端下载')
    expect(wrapper.find('#downloads [data-platform="web"]').exists()).toBe(true)
    expect(wrapper.find('#downloads [data-platform="macos"]').exists()).toBe(true)
    expect(wrapper.find('#downloads [data-platform="windows"]').exists()).toBe(true)
    expect(wrapper.find('#downloads [data-platform="ios"]').exists()).toBe(false)
    expect(wrapper.find('#downloads [data-platform="android"]').exists()).toBe(false)
    expect(wrapper.get('[data-platform="macos"] a').attributes('href')).toContain('Saier-Native-macos-arm64.dmg')
    const windowsHrefs = wrapper.findAll('#downloads [data-platform="windows"] a').map(a => a.attributes('href'))
    expect(windowsHrefs.some(href => href?.includes('Saier-Studio-windows-x86_64-setup.exe'))).toBe(true)
    expect(windowsHrefs.some(href => href?.includes('Saier-Studio-windows-x86_64.zip'))).toBe(true)
    expect(wrapper.text()).toContain('创作体验预览')
    expect(wrapper.text()).toContain('使用说明')
    expect(wrapper.text()).not.toContain('AI 协同')
    expect(wrapper.text()).not.toContain('找不到这个应用')
    expect(wrapper.get('a[href="https://saier.yunle.fun/"]').text()).toContain('打开云绘')
    expect(wrapper.find('a[href="https://github.com/YunYouJun/saier/releases"]').exists()).toBe(true)
    expect(wrapper.find('a[href="https://docs.saier.yunle.fun/"]').exists()).toBe(true)
    expect(h.getAppSupport).not.toHaveBeenCalled()
    expect(h.getAppBySlug).toHaveBeenCalledTimes(1)

    // Interactive web mini-canvas brush, stabilizer toggle & color switcher update without mutating layout.
    const brushButtons = wrapper.findAll('[data-testid="saier-brush-btn"]')
    const colorSwatches = wrapper.findAll('[data-testid="saier-color-swatch"]')
    const stabilizerToggle = wrapper.get('[data-testid="saier-stabilizer-toggle"]')
    expect(brushButtons).toHaveLength(3)
    expect(colorSwatches).toHaveLength(5)
    await brushButtons[1]!.trigger('click')
    expect(brushButtons[1]!.attributes('aria-pressed')).toBe('true')
    expect(wrapper.text()).toContain('水彩 · 防抖开 · 直接在画纸上试画')
    await stabilizerToggle.trigger('click')
    expect(stabilizerToggle.attributes('aria-pressed')).toBe('false')
    expect(wrapper.text()).toContain('水彩 · 原笔迹 · 直接在画纸上试画')
    await colorSwatches[2]!.trigger('click')
    expect(colorSwatches[2]!.attributes('aria-pressed')).toBe('true')

    // All 4 showcase tabs & panels stay mounted; switching to 快速水印 previews presets & custom signature live.
    const tabs = wrapper.findAll('[role="tab"]')
    const panels = wrapper.findAll('[role="tabpanel"]')
    expect(tabs).toHaveLength(4)
    expect(panels).toHaveLength(4)
    expect(tabs[0]!.attributes('aria-selected')).toBe('true')
    expect(panels[0]!.attributes('aria-hidden')).toBe('false')
    expect(panels[2]!.attributes('aria-hidden')).toBe('true')

    await tabs[2]!.trigger('click')
    expect(tabs[2]!.attributes('aria-selected')).toBe('true')
    expect(panels[2]!.attributes('aria-hidden')).toBe('false')
    expect(wrapper.text()).toContain('原像素保护 · 自定义水印规划中')

    const watermarkPresets = wrapper.findAll('[data-testid="saier-watermark-preset"]')
    expect(watermarkPresets).toHaveLength(3)
    await watermarkPresets[1]!.trigger('click')
    expect(watermarkPresets[1]!.attributes('aria-pressed')).toBe('true')

    const watermarkInput = wrapper.get('[data-testid="saier-watermark-text"]')
    await watermarkInput.setValue('@画师小云')
    expect(panels[2]!.text()).toContain('© @画师小云')
  })

  it('hides the download section and CTA for metadata-only platforms', async () => {
    h.getAppBySlug.mockResolvedValue({
      ...aiSfcApp,
      clients: {
        macos: { minimumVersion: '15+', dmgUrl: 'https://invalid.example.com/a.dmg' },
        windows: { description: '预览' },
        android: { statusLabel: '即将上线' },
        linux: { minimumVersion: 'Ubuntu' },
        ios: { statusLabel: '开发中' },
        githubReleasesUrl: 'https://github.com/YunLeFun/todo/releases',
      },
    })
    const wrapper = await mountDetailPage()
    await flushPromises()
    expect(wrapper.find('#downloads').exists()).toBe(false)
    expect(wrapper.find('a[href="#downloads"]').exists()).toBe(false)
  })

  it('promotes download CTA to primary and omits web card for native-only apps', async () => {
    const nativeOnlyApp: AppRecord = {
      ...aiSfcApp,
      _id: 'native-only-demo-id',
      slug: 'native-only-demo',
      marketShortName: 'native-only-demo',
      name: '纯原生示例',
      websiteUrl: '',
      clients: {
        web: false,
        ios: {
          minimumVersion: 'iOS 17+',
          appStoreUrl: 'https://apps.apple.com/app/id123',
        },
      },
    }
    h.route.path = '/apps/native-only-demo'
    h.route.params = { slug: 'native-only-demo' }
    h.getAppBySlug.mockResolvedValue(nativeOnlyApp)

    const wrapper = await mountDetailPage()
    await flushPromises()

    const primaryCta = wrapper.get('.app-detail-hero__cta')
    expect(primaryCta.attributes('href')).toBe('#downloads')
    expect(primaryCta.text()).toContain('下载客户端')
    expect(wrapper.findAll('a[href="#downloads"]')).toHaveLength(1)
    expect(wrapper.find('#downloads [data-platform="web"]').exists()).toBe(false)
    expect(wrapper.find('#downloads [data-platform="ios"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('App Store')
  })

  it('renders the curated official cook landing fallback with App Store link and interactive ingredient matcher', async () => {
    h.route.path = '/apps/cook'
    h.route.params = { slug: 'cook' }
    h.getAppBySlug.mockResolvedValue(null)

    const wrapper = await mountDetailPage()
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('云食册')
    const hero = wrapper.get('.app-detail-hero')
    expect(hero.get('.app-detail-hero__cta').text()).toContain('打开云食册')
    expect(hero.get('a[href="#downloads"]').text()).toContain('下载客户端')
    expect(hero.get('details a[href="/apps/cook/changelog"]').text()).toContain('更新日志')
    expect(hero.get('details').text()).not.toContain('投币')
    expect(wrapper.find('#downloads [data-platform="web"]').exists()).toBe(true)
    expect(wrapper.find('#downloads [data-platform="ios"]').exists()).toBe(true)
    expect(wrapper.find('#downloads [data-platform="android"]').exists()).toBe(false)
    expect(wrapper.find('a[href="https://apps.apple.com/cn/app/id6824589542"]').exists()).toBe(true)
    expect(wrapper.find('a[href="https://cook.yunle.fun/"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('全端厨房体验')

    const chips = wrapper.findAll('[data-testid="cook-ingredient-chip"]')
    expect(chips).toHaveLength(4)
    expect(wrapper.text()).toContain('匹配 1 道菜谱')
    expect(wrapper.text()).toContain('番茄炒蛋')
    await chips[2]!.trigger('click') // add 土豆 -> matches 番茄炒蛋 + 番茄土豆汤 + 土豆烘蛋
    expect(wrapper.text()).toContain('匹配 3 道菜谱')
  })

  it('renders the curated official life landing fallback as native-only with TestFlight and interactive badges', async () => {
    h.route.path = '/apps/life'
    h.route.params = { slug: 'life' }
    h.getAppBySlug.mockResolvedValue(null)

    const wrapper = await mountDetailPage()
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('云生')
    const primaryCta = wrapper.get('.app-detail-hero__cta')
    expect(primaryCta.attributes('href')).toBe('#downloads')
    expect(primaryCta.text()).toContain('下载客户端')
    expect(wrapper.find('#downloads [data-platform="web"]').exists()).toBe(false)
    expect(wrapper.find('#downloads [data-platform="ios"]').exists()).toBe(true)
    expect(wrapper.find('#downloads [data-platform="android"]').exists()).toBe(false)
    expect(wrapper.find('a[href="https://testflight.apple.com/join/uDjccAxy"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('收藏你的闪光时刻')

    const badges = wrapper.findAll('[data-testid="life-badge-btn"]')
    expect(badges).toHaveLength(3)
    expect(wrapper.text()).toContain('已收藏 1 / 3 枚纪念章')
    await badges[1]!.trigger('click')
    expect(wrapper.text()).toContain('已收藏 2 / 3 枚纪念章')
  })

  it('applies anti-overflow layout constraints across detail page, showcase stage, download cards, and sidebar', async () => {
    h.route.path = '/apps/todo'
    h.route.params = { slug: 'todo' }
    h.getAppBySlug.mockResolvedValue(null)

    const wrapper = await mountDetailPage()
    await flushPromises()

    expect(wrapper.find('.app-detail-page').exists()).toBe(true)

    const sidebar = wrapper.get('aside')
    expect(sidebar.classes()).toContain('min-w-0')

    const stageWrapper = wrapper.get('[role="tabpanel"] .landing-tabpanel__grid > div:nth-child(2)')
    expect(stageWrapper.classes()).toContain('min-w-0')
    expect(stageWrapper.classes()).not.toContain('shrink-0')

    const webCard = wrapper.get('[data-platform="web"]')
    expect(webCard.classes()).toContain('min-w-0')
  })

  it('keeps native-only Hero CTA and exposes infoWebsiteUrl in links when websiteUrl is set', async () => {
    const nativeWithInfoSite: AppRecord = {
      ...aiSfcApp,
      _id: 'native-info-id',
      slug: 'native-info-demo',
      marketShortName: 'native-info-demo',
      name: '纯原生带官网',
      websiteUrl: 'https://native-info.example.com',
      clients: {
        web: false,
        ios: {
          minimumVersion: 'iOS 17+',
          appStoreUrl: 'https://apps.apple.com/app/id123',
        },
      },
    }
    h.route.path = '/apps/native-info-demo'
    h.route.params = { slug: 'native-info-demo' }
    h.getAppBySlug.mockResolvedValue(nativeWithInfoSite)

    const wrapper = await mountDetailPage()
    await flushPromises()

    const primaryCta = wrapper.get('.app-detail-hero__cta')
    expect(primaryCta.attributes('href')).toBe('#downloads')
    expect(wrapper.find('#downloads [data-platform="web"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('官方网站')
    expect(wrapper.find('a[href="https://native-info.example.com/"]').exists()).toBe(true)
  })

  it('does not resurrect delisted apps or serve fallback on upstream 5xx errors', async () => {
    h.route.path = '/apps/todo'
    h.route.params = { slug: 'todo' }
    h.getAppBySlug.mockResolvedValue({
      ...aiSfcApp,
      _id: 'delisted-todo',
      slug: 'todo',
      marketShortName: 'todo',
      publicationStatus: 'delisted',
    })

    const delistedWrapper = await mountDetailPage()
    await flushPromises()

    expect(delistedWrapper.text()).toContain('该应用已下架，暂不可访问')
    expect(delistedWrapper.find('h1').exists()).toBe(false)

    h.getAppBySlug.mockRejectedValue(new Error('503 Service Unavailable'))
    const errorWrapper = await mountDetailPage()
    await flushPromises()

    expect(errorWrapper.text()).toContain('应用信息暂时走散了')
    expect(errorWrapper.find('h1').exists()).toBe(false)
  })

  it('prevents third-party owner-scoped apps with curated slugs from inheriting official landing', async () => {
    h.route.path = '/u/someone/apps/cook'
    h.route.params = { owner: 'someone', slug: 'cook' }
    h.getAppBySlug.mockResolvedValue({
      ...aiSfcApp,
      _id: 'third-party-cook',
      ownerLogin: 'someone',
      ownerId: 'other-uid',
      ownerUid: 'other-uid',
      isOfficial: false,
      slug: 'cook',
      marketShortName: undefined,
      name: '别人的食谱',
      websiteUrl: 'https://other.example.com',
      githubRepo: undefined,
    })

    const wrapper = await mountDetailPage()
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('别人的食谱')
    expect(wrapper.text()).not.toContain('全端厨房体验')
    expect(wrapper.find('#downloads [data-platform="ios"]').exists()).toBe(false)
  })

  it('preserves Saier mini-canvas strokes across fractional DPR pointerdown events', async () => {
    const originalDpr = window.devicePixelRatio
    Object.defineProperty(window, 'devicePixelRatio', { value: 1.25, configurable: true })

    const clearRect = vi.fn()
    const fakeCtx = {
      clearRect,
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      save: vi.fn(),
      restore: vi.fn(),
      setTransform: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      stroke: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
    }
    const origGetContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = vi.fn(() => fakeCtx as unknown as RenderingContext) as typeof HTMLCanvasElement.prototype.getContext

    try {
      h.route.path = '/apps/saier'
      h.route.params = { slug: 'saier' }
      h.getAppBySlug.mockResolvedValue(null)

      const wrapper = await mountDetailPage()
      await flushPromises()

      const canvas = wrapper.get('[data-testid="saier-mini-canvas"]')
      // Sample stroke on mount cleared once, then first user stroke clears sample once.
      const callsBeforeFirstStroke = clearRect.mock.calls.length
      await canvas.trigger('pointerdown', { clientX: 20, clientY: 20, pointerId: 1 })
      await canvas.trigger('pointerup', { pointerId: 1 })
      expect(clearRect.mock.calls.length).toBe(callsBeforeFirstStroke + 1)

      // Second stroke at fractional DPR (1.25 -> 350x190) must NOT reset width or call clearRect again.
      await canvas.trigger('pointerdown', { clientX: 60, clientY: 40, pointerId: 1 })
      await canvas.trigger('pointerup', { pointerId: 1 })
      expect(clearRect.mock.calls.length).toBe(callsBeforeFirstStroke + 1)
      expect((canvas.element as HTMLCanvasElement).width).toBe(350)
      expect((canvas.element as HTMLCanvasElement).height).toBe(190)
    }
    finally {
      HTMLCanvasElement.prototype.getContext = origGetContext
      Object.defineProperty(window, 'devicePixelRatio', { value: originalDpr, configurable: true })
    }
  })

  it('links the shared YunMerch desktop release to the product changelog and clears stale metadata', async () => {
    h.route.path = '/apps/yunmerch'
    h.route.params = { slug: 'yunmerch' }
    h.ssrApp = ref({
      ...aiSfcApp,
      marketShortName: 'yunmerch',
      slug: 'yunmerch',
      name: '云造',
      clients: { releasePrefix: 'yunmerch' },
    })
    const publishedAt = '2026-12-29T10:31:02.172Z'
    h.releaseManifest.value = {
      product: 'yunmerch',
      updatedAt: '2026-12-30T00:00:00Z',
      platforms: {
        windows: { version: '0.2.1', publishedAt: '2026-12-29T10:31:01.992Z' },
        macos: { version: '0.2.1', publishedAt },
      },
    }

    const wrapper = await mountDetailPage()
    const meta = wrapper.get('.app-detail-hero__meta')
    const release = meta.get('a[href="/apps/yunmerch/changelog"]')
    expect(release.get('[data-slot="badge"]').text()).toBe('最新 v0.2.1')
    expect(release.get('time').attributes('datetime')).toBe(publishedAt)
    expect(release.get('time').text()).toBe('发布于 2026-12-29 18:31')
    expect(release.text()).toContain('更新日志')
    expect(meta.text()).not.toContain('更新于')

    h.releaseManifest.value = null
    await flushPromises()
    expect(meta.text()).toContain('更新于')
    expect(meta.find('time').exists()).toBe(false)
  })

  it('shares a stable Studio release across the Saier hero and both desktop downloads', async () => {
    h.route.path = '/apps/saier'
    h.route.params = { slug: 'saier' }
    h.getAppBySlug.mockResolvedValue(null)
    const base = 'https://dl.yunle.fun/saier/studio-v0.5.5'
    h.releaseManifest.value = {
      version: '0.5.5',
      publishedAt: '2026-12-22T16:03:00Z',
      installer: `${base}/Saier-Studio-windows-x86_64-setup.exe`,
      portable: `${base}/Saier-Studio-windows-x86_64.zip`,
      macosDmg: `${base}/Saier-Native-macos-arm64.dmg`,
    }

    const wrapper = await mountDetailPage()
    await flushPromises()
    const release = wrapper.get('.app-detail-hero__meta a[href="/apps/saier/changelog"]')
    expect(release.text()).toContain('最新 v0.5.5')
    expect(release.get('time').text()).toBe('发布于 2026-12-23 00:03')
    for (const platform of ['windows', 'macos']) {
      const card = wrapper.get(`#downloads [data-platform="${platform}"]`)
      expect(card.text()).toContain('v0.5.5')
      expect(card.get('a').attributes('href')).toContain(base)
      expect(card.find('time').exists()).toBe(false)
    }
  })

  it('renders manifest-driven multi-arch downloads for an official app with no curated landing', async () => {
    const padApp: AppRecord = {
      ...aiSfcApp,
      _id: 'pad-db-id',
      marketShortName: 'pad',
      slug: 'pad',
      name: '云板',
      description: '零账号、纯本地跨端触控板',
      githubRepo: 'YunLeFun/pad',
      websiteUrl: 'https://pad.yunle.fun',
      clients: {
        releasePrefix: 'pad',
        web: false,
        ios: { testFlightUrl: 'https://testflight.apple.com/join/7fDMkuy6', minimumVersion: 'iOS 17.0+' },
      },
    }
    h.route.path = '/apps/pad'
    h.route.params = { slug: 'pad' }
    h.ssrApp = ref(padApp)
    h.releaseManifest = ref({
      schemaVersion: 1,
      product: 'pad',
      updatedAt: '2026-12-24T04:00:00.000Z',
      platforms: {
        macos: {
          version: '0.1.1',
          tag: 'macos-v0.1.1',
          publishedAt: '2026-12-24T04:00:00.000Z',
          prerelease: false,
          minimumVersion: 'macOS 14.0+',
          checksumsUrl: 'https://dl.yunle.fun/pad/macos-v0.1.1/SHA256SUMS.txt',
          assets: [{
            id: 'macos-dmg',
            kind: 'dmg',
            arch: 'universal',
            label: '下载 macOS DMG',
            fileName: 'YunPadMac-0.1.1.dmg',
            url: 'https://dl.yunle.fun/pad/macos-v0.1.1/YunPadMac-0.1.1.dmg',
            size: 123456,
            sha256: 'a'.repeat(64),
          }],
        },
        windows: {
          version: '0.2.0',
          tag: 'windows-v0.2.0',
          publishedAt: '2026-12-24T05:12:00.000Z',
          prerelease: false,
          checksumsUrl: 'https://dl.yunle.fun/pad/windows-v0.2.0/SHA256SUMS.txt',
          assets: [
            {
              id: 'win-x64',
              kind: 'portable',
              arch: 'x64',
              label: '下载 x64 EXE',
              fileName: 'YunPadWin-amd64.exe',
              url: 'https://dl.yunle.fun/pad/windows-v0.2.0/YunPadWin-amd64.exe',
              size: 4000,
              sha256: 'b'.repeat(64),
            },
            {
              id: 'win-arm64',
              kind: 'portable',
              arch: 'arm64',
              label: '下载 ARM64 EXE',
              fileName: 'YunPadWin-arm64.exe',
              url: 'https://dl.yunle.fun/pad/windows-v0.2.0/YunPadWin-arm64.exe',
              size: 4100,
              sha256: 'c'.repeat(64),
            },
          ],
        },
      },
    })

    const wrapper = await mountDetailPage()
    await flushPromises()
    const html = wrapper.html()
    const release = wrapper.get('.app-detail-hero__release')
    expect(release.attributes('href')).toBe('https://github.com/YunLeFun/pad/releases')
    expect(release.text()).toContain('最新 Windows v0.2.0')
    expect(wrapper.get('[data-platform="macos"] time').text()).toBe('发布于 2026-12-24 12:00')
    expect(wrapper.get('[data-platform="windows"] time').text()).toBe('发布于 2026-12-24 13:12')
    expect(html).toContain('https://dl.yunle.fun/pad/macos-v0.1.1/YunPadMac-0.1.1.dmg')
    expect(html).toContain('https://dl.yunle.fun/pad/windows-v0.2.0/YunPadWin-amd64.exe')
    expect(html).toContain('https://dl.yunle.fun/pad/windows-v0.2.0/YunPadWin-arm64.exe')
    expect(html).toContain('https://testflight.apple.com/join/7fDMkuy6')
    expect(html).toContain('按设备选择合适的客户端版本')
    expect(html).not.toContain('云乐坊账号实时同步')
    expect(html).not.toContain('打开网页版')
  })

  it('renders official YunBox fallback landing with desktop downloads, CLI guide, showcase, and links', async () => {
    h.route.path = '/apps/yunbox'
    h.route.params = { slug: 'yunbox' }
    h.getAppBySlug.mockResolvedValue(null)

    const wrapper = await mountDetailPage()
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('云匣')
    expect(wrapper.find('#downloads [data-platform="web"]').exists()).toBe(false)
    expect(wrapper.get('#downloads [data-platform="macos"] a[href="https://github.com/YunLeFun/yunbox/releases/latest/download/YunBox-macOS.zip"]').text()).toContain('下载通用版 ZIP')
    expect(wrapper.get('#downloads [data-platform="windows"] a[href="https://github.com/YunLeFun/yunbox/releases"]').text()).toContain('前往 Releases 下载')
    expect(wrapper.get('#downloads [data-platform="linux"] a[href="https://yunbox.yunle.fun/guide/"]').text()).toContain('查看 CLI 安装指南')
    expect(wrapper.find('a[href="https://github.com/YunLeFun/yunbox/releases"]').exists()).toBe(true)
    expect(wrapper.find('a[href="https://yunbox.yunle.fun/"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('超限已拦截')

    await wrapper.get('[data-testid="yunbox-inspect-ok"]').trigger('click')
    expect(wrapper.text()).toContain('允许推送')
  })

  it('invokes getAppBySlug once when authenticated owner mounts /u/:owner/apps/:slug with session ready', async () => {
    const ownedApp: AppRecord = {
      ...aiSfcApp,
      _id: 'alice-sponsors',
      ownerId: 'alice-id',
      ownerUid: 'alice-id',
      ownerLogin: 'alice',
      slug: 'sponsors',
      marketShortName: undefined,
      name: 'Alice Sponsors',
      isPublic: false,
      isOfficial: false,
      audience: 'owner',
    }
    h.route.path = '/u/alice/apps/sponsors'
    h.route.params = { owner: 'alice', slug: 'sponsors' }
    h.user.value = { id: 'alice-id', login: 'alice' }
    h.getAppBySlug.mockResolvedValue(ownedApp)

    const wrapper = await mountDetailPage()
    await flushPromises()

    expect(h.getAppBySlug).toHaveBeenCalledTimes(1)
    expect(h.getAppBySlug).toHaveBeenCalledWith('sponsors', 'alice', { bypassCache: false })
    expect(wrapper.get('h1').text()).toBe('Alice Sponsors')
  })

  it('loads personal app once for anonymous or non-owner visitor without reloading when non-owner session becomes ready', async () => {
    const publicPersonalApp: AppRecord = {
      ...aiSfcApp,
      _id: 'alice-sponsors',
      ownerId: 'alice-id',
      ownerUid: 'alice-id',
      ownerLogin: 'alice',
      slug: 'sponsors',
      marketShortName: undefined,
      name: 'Alice Sponsors',
      isPublic: true,
      isOfficial: false,
      audience: 'public',
    }
    h.route.path = '/u/alice/apps/sponsors'
    h.route.params = { owner: 'alice', slug: 'sponsors' }
    h.user.value = null
    h.getAppBySlug.mockResolvedValue(publicPersonalApp)

    const wrapper = await mountDetailPage()
    await flushPromises()

    expect(h.getAppBySlug).toHaveBeenCalledTimes(1)
    expect(h.getAppBySlug).toHaveBeenCalledWith('sponsors', 'alice', { bypassCache: false })

    // Different signed-in user session becoming ready must not trigger a redundant reload.
    h.user.value = { id: 'bob-id', login: 'bob' }
    await flushPromises()
    expect(h.getAppBySlug).toHaveBeenCalledTimes(1)
    expect(wrapper.get('h1').text()).toBe('Alice Sponsors')

    // Mounting directly as a different logged-in user also loads exactly once.
    h.getAppBySlug.mockClear()
    const bobWrapper = await mountDetailPage()
    await flushPromises()
    expect(h.getAppBySlug).toHaveBeenCalledTimes(1)
    expect(bobWrapper.get('h1').text()).toBe('Alice Sponsors')
  })

  it('preserves ?new=1 retry schedule and bypassCache on personal app routes without duplicate initial loads', async () => {
    vi.useFakeTimers()
    h.route.path = '/u/alice/apps/brand-new'
    h.route.params = { owner: 'alice', slug: 'brand-new' }
    h.route.query = { new: '1' }
    h.user.value = { id: 'alice-id', login: 'alice' }
    h.getAppBySlug.mockResolvedValue(null)

    const wrapper = await mountDetailPage()
    await vi.runAllTimersAsync()
    await flushPromises()

    expect(h.getAppBySlug).toHaveBeenCalledTimes(6)
    expect(h.getAppBySlug.mock.calls.every(call =>
      call[0] === 'brand-new' && call[1] === 'alice' && call[2]?.bypassCache === true,
    )).toBe(true)
    expect(wrapper.text()).toContain('找不到这个应用')
  })
})
