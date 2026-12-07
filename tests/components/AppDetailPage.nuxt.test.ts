// @vitest-environment nuxt
import type { Ref } from 'vue'
import type { AppRecord } from '../../app/types/app'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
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
mockNuxtImport('useAsyncData', () => () => ({ data: h.ssrApp }))
mockNuxtImport('useTcbAuth', () => () => ({ user: h.user }))
mockNuxtImport('useApps', () => () => ({ getAppBySlug: h.getAppBySlug, deleteApp: h.deleteApp }))
mockNuxtImport('usePublicApps', () => () => ({ getOfficialApps: h.getOfficialApps }))
mockNuxtImport('useAppTips', () => () => ({ getAppSupport: h.getAppSupport, tip: h.tip }))
mockNuxtImport('useFollow', () => () => ({ getRelation: h.getRelation, follow: vi.fn(), unfollow: vi.fn() }))
mockNuxtImport('useAppToast', () => () => ({ add: h.toastAdd }))
mockNuxtImport('onUserSession', () => () => {})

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
        FollowButton: { props: ['targetId'], template: '<button type="button" data-testid="follow-creator">关注</button>' },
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
    expect(wrapper.text()).toContain('AI 春联生成器，让 AI 帮你写春联')
    expect(wrapper.text()).toContain('支持云乐坊统一账号，一次登录即可在各应用间通行')
    expect(wrapper.text()).toContain('@YunYouJun')
    expect(wrapper.text()).toContain('12 云币')
    expect(wrapper.text()).toContain('5 位支持者')
    expect(wrapper.text()).toContain('投币')
    expect(wrapper.text()).not.toContain('可见范围')

    const launchLink = wrapper.get('a[href="https://ai-sfc.yunle.fun/"]')
    expect(launchLink.text()).toContain('打开应用')

    const backLink = wrapper.get('a[href="/explore"]')
    expect(backLink.text()).toContain('浏览应用')
    expect(wrapper.find('a[href="/apps"]').exists()).toBe(false)

    expect(wrapper.findAll('[data-testid="related-card"]').map(node => node.text())).toEqual(['Pixi Painter'])
  })

  it('shows not-found state with explore CTA when app is missing', async () => {
    vi.useFakeTimers()
    h.getAppBySlug.mockResolvedValue(null)

    const wrapper = await mountDetailPage()
    await vi.runAllTimersAsync()
    await flushPromises()

    expect(wrapper.text()).toContain('找不到这个应用')
    expect(wrapper.get('a[href="/explore"]').exists()).toBe(true)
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
    expect(wrapper.text()).toContain('全端体验一览')
    expect(wrapper.text()).toContain('使用说明')
    expect(wrapper.text()).not.toContain('找不到这个应用')
    expect(wrapper.get('a[href="https://todo.yunle.fun"]').text()).toContain('打开应用')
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
})
