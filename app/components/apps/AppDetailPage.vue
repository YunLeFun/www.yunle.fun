<script setup lang="ts">
import type { ClientReleaseManifest } from '#shared/utils/client-release-manifest'
import type { AppSupport } from '~/composables/useAppTips'
import type { AppClientDownloads, AppRecord } from '~/types/app'
import type { ExplorerApp } from '~/types/app-explorer'
import type { UserProfile } from '~/types/social'
import type { SaierWindowsRelease } from '~/utils/saier-release'
import { isCuratedProductSlug } from '#shared/config/products'
import { isValidReleasePrefix } from '#shared/utils/client-release-manifest'
import AppDetailHero from '~/components/apps/AppDetailHero.vue'
import AppDiscoveryCard from '~/components/apps/AppDiscoveryCard.vue'
import { isOfficialOwner } from '~/config'
import { getAppGuide } from '~/config/app-guides'
import {
  getAppLandingFallbackRecord,
  isFallbackAppRecord,
  resolveLandingClientOverrides,
} from '~/config/app-landings'
import {
  formatAppDate,
  formatDisplayUrl,
  isSafeHttpUrl,
  resolveAppDetailMeta,
  selectRelatedApps,
} from '~/utils/app-detail'
import { getAppDetailPath, getOfficialEntryPath, matchesOwnerSession, MY_APPS_PATH } from '~/utils/appRoutes'
import { accountLabel } from '~/utils/displayName'
import { seedPublicAppCache } from '~/utils/public-apps-client'
import { getCachedPublicProfileDirect } from '~/utils/public-profile-client'
import { resolveSaierWindowsRelease, saierManifestUrl } from '~/utils/saier-release'
import { resolveFinanceOrigin } from '~/utils/yunle-finance-http'
import AppReviews from './AppReviews.vue'

const route = useRoute()
const router = useRouter()
const config = useRuntimeConfig()
const { user } = useTcbAuth()
const { getAppBySlug, deleteApp: removeApp } = useApps()
const { getOfficialApps } = usePublicApps()
const toast = useAppToast()

const AppClientDownloadsComponent = defineAsyncComponent(() => import('~/components/apps/AppClientDownloads.vue'))
const AppLandingShowcase = defineAsyncComponent(() => import('~/components/apps/AppLandingShowcase.vue'))

const slug = computed(() => String(route.params.slug || ''))
const ownerParam = computed(() => route.params.owner ? String(route.params.owner) : undefined)
const isCuratedProduct = computed(() => !ownerParam.value && isCuratedProductSlug(slug.value))
const isNew = computed(() => route.query.new === '1')
const skipSsrForNew = computed(() => isNew.value && !isCuratedProduct.value)
const detailScopeKey = computed(() =>
  ownerParam.value
    ? `owner:${ownerParam.value.toLowerCase()}:${slug.value}`
    : `public:${slug.value}`,
)

const apiOrigin = resolveFinanceOrigin(config.public.financeOrigin).replace(/\/+$/, '')

const ssrFailed = useState<boolean>(`app-detail-failed:${detailScopeKey.value}`, () => false)
const ssrRemovalReason = useState<string | null>(`app-detail-removed:${detailScopeKey.value}`, () => null)

const REMOVED_PUBLICATION_STATUSES = new Set(['delisted', 'suspended'])
const REMOVAL_STATUS_CODES = new Set([403, 410, 451])
const REMOVAL_REASON_BY_CODE: Record<string, string> = {
  APP_DELISTED: '该应用已下架，暂不可访问',
  DELISTED: '该应用已下架，暂不可访问',
  APP_SUSPENDED: '该应用已暂停访问',
  SUSPENDED: '该应用已暂停访问',
}

function isRemovedAppRecord(app: Pick<AppRecord, 'publicationStatus'>): boolean {
  return Boolean(app.publicationStatus && REMOVED_PUBLICATION_STATUSES.has(app.publicationStatus))
}

function resolveRemovalMessage(err: unknown): string | null {
  if (!err || typeof err !== 'object')
    return null
  const candidate = err as {
    statusCode?: number
    status?: number
    response?: { status?: number }
    data?: { code?: string }
  }
  const code = typeof candidate.data?.code === 'string' ? candidate.data.code.toUpperCase() : ''
  if (code && REMOVAL_REASON_BY_CODE[code])
    return REMOVAL_REASON_BY_CODE[code]
  const status = candidate.statusCode ?? candidate.status ?? candidate.response?.status
  if (typeof status === 'number' && REMOVAL_STATUS_CODES.has(status))
    return '该应用已下架或暂不可访问'
  return null
}

// Preload public app details during SSR so visitors and crawlers receive full HTML and SEO metadata.
const { data: ssrApp } = await useAsyncData<AppRecord | null>(
  () => `app-detail:${detailScopeKey.value}`,
  async () => {
    ssrFailed.value = false
    ssrRemovalReason.value = null
    if (ownerParam.value || skipSsrForNew.value || !slug.value)
      return null
    try {
      const found = await getAppBySlug(slug.value)
      if (found) {
        if (isRemovedAppRecord(found)) {
          ssrRemovalReason.value = found.publicationStatus === 'suspended'
            ? '该应用已暂停访问'
            : '该应用已下架，暂不可访问'
          return null
        }
        return found
      }
      return getAppLandingFallbackRecord(slug.value)
    }
    catch (err: unknown) {
      const reason = resolveRemovalMessage(err)
      if (reason) {
        ssrRemovalReason.value = reason
        return null
      }
      ssrFailed.value = true
      return null
    }
  },
)

const initialFallback = !ownerParam.value && !skipSsrForNew.value && !ssrFailed.value && !ssrRemovalReason.value
  ? getAppLandingFallbackRecord(slug.value)
  : null

const appData = ref<AppRecord | null>(
  ownerParam.value
    ? null
    : (ssrApp.value ?? initialFallback),
)
// 保留客户端重试与新建流程，避免爬虫将缺失或暂时失败的详情页当作正常内容。
if (import.meta.server && !ownerParam.value && !skipSsrForNew.value && !appData.value)
  setResponseStatus(ssrFailed.value ? 503 : 404)

const hadLiveSsrApp = Boolean(!ownerParam.value && ssrApp.value && !isFallbackAppRecord(ssrApp.value))
const loading = ref(!appData.value && !ssrFailed.value && !ssrRemovalReason.value)
const loadError = ref(ssrFailed.value)
const removalReason = ref<string | null>(ssrRemovalReason.value)
const deleting = ref(false)
const showDeleteConfirm = ref(false)

const creatorProfile = ref<UserProfile | null>(null)
const relatedApps = ref<ExplorerApp[]>([])
const supportStats = ref<AppSupport | null>(null)
const supportLoading = ref(true)
const { copiedKey: copiedField, copy: copyToClipboard } = useCopyFeedback<'url' | 'slug'>()
const flashedKey = shallowRef<string | null>(null)
let flashTimer: ReturnType<typeof setTimeout> | undefined
let loadSequence = 0
let startedLoadScopeKey: string | null = null

onBeforeUnmount(() => {
  loadSequence += 1
  if (flashTimer !== undefined)
    clearTimeout(flashTimer)
})

watch([() => appData.value?._id, () => user.value?.id], ([appId, uid]) => {
  if (appId && uid && !isFallbackAppRecord({ _id: appId }))
    trackCloudAchievement({ kind: 'explore', appId })
})

watch(() => appData.value?._id, () => {
  supportStats.value = null
  supportLoading.value = true
})

const isFallbackRecord = computed(() => Boolean(appData.value && isFallbackAppRecord(appData.value)))

const ownerId = computed(() => appData.value?.ownerUid || appData.value?.ownerId)
const isOwner = computed(() => {
  if (!user.value || !appData.value || isFallbackRecord.value)
    return false
  return user.value.id === ownerId.value
})

const runtimeClientOverrides = computed<AppClientDownloads | undefined>(() => {
  if (!appData.value)
    return undefined
  const trustedOfficial = Boolean(appData.value.isOfficial) || isOfficialOwner(appData.value.ownerLogin)
  if (!trustedOfficial)
    return undefined
  if (ownerParam.value && !isOfficialOwner(ownerParam.value))
    return undefined
  const activeSlug = appData.value.marketShortName || appData.value.slug
  return resolveLandingClientOverrides(activeSlug, config.public as Record<string, unknown>)
})

const officialReleasePrefix = computed<string | null>(() => {
  const app = appData.value
  if (!app || app.isOfficial !== true)
    return null
  const prefix = app.clients?.releasePrefix
  return isValidReleasePrefix(prefix) ? prefix : null
})

// 云绘仍使用独立的 Studio 清单。页头和下载区共用同一次 SSR 请求。
const useStudioManifest = computed(() => {
  const app = appData.value
  return !officialReleasePrefix.value && app?.isOfficial === true && (app.marketShortName || app.slug) === 'saier'
})

const { data: releaseData } = await useAsyncData<ClientReleaseManifest | SaierWindowsRelease | null>(
  () => useStudioManifest.value ? 'app-release:studio:saier' : `app-release:${officialReleasePrefix.value || 'none'}`,
  async () => {
    if (useStudioManifest.value) {
      const manifest = await $fetch<unknown>(saierManifestUrl, {
        timeout: 4000,
        retry: 0,
        credentials: 'omit',
        redirect: 'error',
      }).catch(() => null)
      return resolveSaierWindowsRelease(manifest)
    }
    const prefix = officialReleasePrefix.value
    if (!prefix)
      return null
    const res = await $fetch<{ manifest: ClientReleaseManifest }>(`/api/apps-platform/releases/${encodeURIComponent(prefix)}`, {
      timeout: 4000,
      retry: 0,
    }).catch(() => null)
    if (!res?.manifest || res.manifest.product !== prefix)
      return null
    return res.manifest
  },
)

const detailMeta = computed(() => {
  const release = releaseData.value
  return appData.value
    ? resolveAppDetailMeta(appData.value, {
        clientOverrides: runtimeClientOverrides.value,
        releaseManifest: release && 'platforms' in release ? release : null,
        studioRelease: useStudioManifest.value && release && 'installer' in release ? release : null,
      })
    : null
})

const creatorId = computed(() => creatorProfile.value?.userId || ownerId.value)
const creatorDisplayName = computed(() =>
  appData.value?.developerName?.trim()
  || accountLabel(creatorProfile.value),
)

const canonicalDirectory = { to: '/apps', label: '浏览应用' }

const backTarget = computed(() => {
  if (appData.value && !appData.value.isPublic)
    return { to: MY_APPS_PATH, label: '返回我的应用' }

  if (import.meta.client) {
    const rawBack = router.options.history?.state?.back
    if (typeof rawBack === 'string' && rawBack.startsWith('/') && !rawBack.startsWith('//')) {
      const backPath = rawBack.split(/[?#]/, 1)[0]?.replace(/\/+$/, '') || '/'
      if (backPath === '/apps')
        return { to: rawBack, label: '浏览应用' }
      if (backPath === MY_APPS_PATH)
        return { to: rawBack, label: '返回我的应用' }
    }
  }

  return canonicalDirectory
})

const serviceLinks = computed(() => {
  if (!appData.value || !detailMeta.value)
    return []

  const links: Array<{
    key: string
    label: string
    display: string
    href: string
    icon: string
    copyable?: boolean
  }> = []

  if (detailMeta.value.primaryUrl) {
    const hasWebsite = isSafeHttpUrl(appData.value.websiteUrl)
    links.push({
      key: 'website',
      label: hasWebsite ? '网页入口' : '备用入口',
      display: formatDisplayUrl(detailMeta.value.primaryUrl),
      href: detailMeta.value.primaryUrl,
      icon: 'i-lucide-globe',
      copyable: true,
    })
  }
  else if (detailMeta.value.infoWebsiteUrl) {
    links.push({
      key: 'website',
      label: '官方网站',
      display: formatDisplayUrl(detailMeta.value.infoWebsiteUrl),
      href: detailMeta.value.infoWebsiteUrl,
      icon: 'i-lucide-globe',
      copyable: true,
    })
  }
  if (detailMeta.value.backupUrl) {
    links.push({
      key: 'backup',
      label: '备用线路',
      display: formatDisplayUrl(detailMeta.value.backupUrl),
      href: detailMeta.value.backupUrl,
      icon: 'i-lucide-link',
    })
  }
  if (detailMeta.value.githubUrl) {
    links.push({
      key: 'github',
      label: 'GitHub 仓库',
      display: appData.value.githubRepo?.trim() || formatDisplayUrl(detailMeta.value.githubUrl),
      href: detailMeta.value.githubUrl,
      icon: 'i-ri-github-fill',
    })
  }
  if (detailMeta.value.clients.githubReleasesUrl) {
    links.push({
      key: 'releases',
      label: 'GitHub Releases',
      display: formatDisplayUrl(detailMeta.value.clients.githubReleasesUrl),
      href: detailMeta.value.clients.githubReleasesUrl,
      icon: 'i-lucide-package',
    })
  }
  if (detailMeta.value.docsUrl && detailMeta.value.docsUrl !== detailMeta.value.supportUrl) {
    links.push({
      key: 'docs',
      label: '使用与开发文档',
      display: formatDisplayUrl(detailMeta.value.docsUrl),
      href: detailMeta.value.docsUrl,
      icon: 'i-lucide-book-open',
    })
  }
  if (detailMeta.value.supportUrl) {
    links.push({
      key: 'support',
      label: '使用支持',
      display: formatDisplayUrl(detailMeta.value.supportUrl),
      href: detailMeta.value.supportUrl,
      icon: 'i-lucide-life-buoy',
    })
  }
  if (detailMeta.value.privacyPolicyUrl) {
    links.push({
      key: 'privacy',
      label: '隐私政策',
      display: formatDisplayUrl(detailMeta.value.privacyPolicyUrl),
      href: detailMeta.value.privacyPolicyUrl,
      icon: 'i-lucide-shield',
    })
  }

  return links
})

const guide = computed(() => {
  const app = appData.value
  if (!app || isNew.value || ownerParam.value || app.marketShortName !== slug.value)
    return null
  return getAppGuide(app)
})
const pageTitle = computed(() => {
  const name = appData.value?.name || '应用详情'
  return guide.value ? `${name}｜${guide.value.focus}` : name
})
const summary = computed(() => guide.value?.summary || appData.value?.description || '探索云乐坊的精选云端应用。')

useSeoMeta({
  title: pageTitle,
  description: summary,
  ogTitle: () => `${pageTitle.value} - 云乐坊`,
  ogDescription: summary,
  twitterTitle: pageTitle,
  twitterDescription: summary,
})

useHead(() => {
  const app = appData.value
  if (!app || !guide.value)
    return {}
  const site = config.public.siteUrl.replace(/\/+$/, '')
  const url = site + getAppDetailPath(app)
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        'name': app.name,
        'url': url,
        'description': summary.value,
        'inLanguage': 'zh-CN',
      },
      {
        '@type': 'BreadcrumbList',
        'itemListElement': [
          { '@type': 'ListItem', 'position': 1, 'name': '云乐坊', 'item': `${site}/` },
          { '@type': 'ListItem', 'position': 2, 'name': '应用', 'item': `${site}/apps` },
          { '@type': 'ListItem', 'position': 3, 'name': app.name, 'item': url },
        ],
      },
    ],
  }
  return {
    script: [{
      key: 'app-detail-schema',
      type: 'application/ld+json',
      textContent: JSON.stringify(data).replace(/</g, '\\u003c'),
    }],
  }
})

async function loadApp(options: { silent?: boolean, bypassCache?: boolean, maxRetries?: number } = {}) {
  startedLoadScopeKey = detailScopeKey.value
  const sequence = ++loadSequence
  const expectedPath = route.path
  if (!options.silent && !appData.value)
    loading.value = true
  loadError.value = false
  removalReason.value = null

  try {
    // Newly created apps may take a moment to appear in search/index projections.
    const maxRetries = options.maxRetries ?? (isNew.value ? 6 : 3)
    const baseDelay = isNew.value ? 600 : 500
    const wasFallback = isFallbackRecord.value

    for (let i = 0; i < maxRetries; i++) {
      const found = await getAppBySlug(slug.value, ownerParam.value, {
        bypassCache: options.bypassCache || isNew.value || i > 0,
      })
      if (sequence !== loadSequence)
        return
      if (found) {
        if (isRemovedAppRecord(found)) {
          appData.value = null
          removalReason.value = found.publicationStatus === 'suspended'
            ? '该应用已暂停访问'
            : '该应用已下架，暂不可访问'
          return
        }
        appData.value = found
        break
      }
      if (!options.silent || !wasFallback)
        appData.value = null
      if (i < maxRetries - 1)
        await new Promise(resolve => setTimeout(resolve, baseDelay * (i + 1)))
    }
    if (!appData.value && !removalReason.value && !ownerParam.value && !skipSsrForNew.value)
      appData.value = getAppLandingFallbackRecord(slug.value)
    if (appData.value && !ownerParam.value) {
      const canonicalPath = getAppDetailPath(appData.value)
      if (route.path === expectedPath && route.path !== canonicalPath)
        await router.replace({ path: canonicalPath, query: route.query, hash: route.hash })
    }
  }
  catch (err: unknown) {
    if (sequence !== loadSequence)
      return
    const reason = resolveRemovalMessage(err)
    if (reason) {
      appData.value = null
      removalReason.value = reason
      loadError.value = false
      return
    }
    if (!hadLiveSsrApp)
      appData.value = null
    if (!appData.value)
      loadError.value = true
    console.error('加载应用失败:', err)
  }
  finally {
    if (sequence === loadSequence)
      loading.value = false
  }
}

let profileSequence = 0
watch(() => appData.value?.ownerLogin, async (login) => {
  const sequence = ++profileSequence
  creatorProfile.value = null
  if (!import.meta.client || !login || !apiOrigin)
    return
  try {
    const profile = await getCachedPublicProfileDirect(
      { login },
      { apiOrigin },
    )
    if (sequence === profileSequence)
      creatorProfile.value = profile
  }
  catch {
    if (sequence === profileSequence)
      creatorProfile.value = null
  }
}, { immediate: true })

let relatedSequence = 0
watch([() => appData.value?._id, () => appData.value?.isPublic], async ([appId, isPublic]) => {
  const sequence = ++relatedSequence
  relatedApps.value = []
  if (!import.meta.client || !appId || !isPublic || !appData.value)
    return
  try {
    const current = appData.value
    const catalog = await getOfficialApps()
    if (sequence === relatedSequence)
      relatedApps.value = selectRelatedApps(current, catalog, 3)
  }
  catch {
    if (sequence === relatedSequence)
      relatedApps.value = []
  }
}, { immediate: true })

onMounted(() => {
  if (ssrFailed.value || ssrRemovalReason.value)
    return
  if (startedLoadScopeKey === detailScopeKey.value)
    return
  if (appData.value && !ownerParam.value && !skipSsrForNew.value) {
    if (isFallbackRecord.value) {
      void loadApp({ silent: true, maxRetries: 1 })
      return
    }
    seedPublicAppCache(appData.value, slug.value)
    const canonicalPath = getAppDetailPath(appData.value)
    if (route.path !== canonicalPath)
      void router.replace({ path: canonicalPath, query: route.query, hash: route.hash })
    return
  }
  void loadApp()
})

onUserSession(() => {
  if (ownerParam.value && matchesOwnerSession(user.value, ownerParam.value))
    void loadApp({ silent: Boolean(appData.value) })
})

async function copyText(value: string, field: 'url' | 'slug', title: string, flashTarget?: string) {
  const ok = await copyToClipboard(value, field)
  if (!ok) {
    toast.add({ title: '复制失败', description: '请手动复制内容', color: 'warning' })
    return
  }

  if (flashTarget) {
    flashedKey.value = flashTarget
    if (flashTimer !== undefined)
      clearTimeout(flashTimer)
    flashTimer = setTimeout(() => {
      flashedKey.value = null
    }, 240)
  }

  toast.add({ title, icon: 'i-lucide-check', color: 'success' })
}

async function handleDelete() {
  if (!appData.value)
    return
  try {
    deleting.value = true
    await removeApp(appData.value._id, appData.value.writeVersion)
    toast.add({ title: '下架成功', description: '应用已下架，短名仍保留', color: 'success' })
    router.push(MY_APPS_PATH)
  }
  catch (err: unknown) {
    toast.add({
      title: '下架失败',
      description: err instanceof Error ? err.message : '请稍后重试',
      color: 'error',
    })
  }
  finally {
    deleting.value = false
    showDeleteConfirm.value = false
  }
}
</script>

<template>
  <div class="app-detail-page">
    <AppContainer class="py-6 sm:py-10">
      <!-- 无框骨架占位 -->
      <div v-if="loading" class="mx-auto max-w-5xl space-y-10" aria-busy="true" aria-label="正在加载应用详情">
        <div class="ylf-shimmer h-5 w-24 rounded-full" />
        <div class="space-y-5 py-6 sm:py-12">
          <div class="ylf-shimmer size-20 rounded-[22%]" />
          <div class="ylf-shimmer h-3.5 w-36 rounded-full" />
          <div class="ylf-shimmer h-12 w-64 max-w-full rounded-xl" />
          <div class="ylf-shimmer h-5 w-96 max-w-full rounded-full" />
          <div class="flex gap-3 pt-2">
            <div class="ylf-shimmer h-11 w-32 rounded-xl" />
            <div class="ylf-shimmer h-11 w-24 rounded-xl" />
          </div>
        </div>
        <div class="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-16">
          <div class="space-y-4">
            <div class="ylf-shimmer h-14 w-full rounded-lg" />
            <div class="ylf-shimmer h-14 w-full rounded-lg" />
            <div class="ylf-shimmer h-14 w-full rounded-lg" />
          </div>
          <div class="space-y-6">
            <div class="ylf-shimmer h-16 w-full rounded-lg" />
            <div class="ylf-shimmer h-32 w-full rounded-lg" />
          </div>
        </div>
      </div>

      <!-- 网络 / 服务异常 -->
      <div v-else-if="loadError && !appData" class="ylf-empty-state ylf-rise mx-auto max-w-2xl rounded-[var(--ylf-radius-lg)] px-4 py-20 text-center">
        <span class="ylf-empty-cloud ylf-bob size-16!" aria-hidden="true">
          <Icon name="i-lucide-cloud-off" class="size-8" />
        </span>
        <p class="mb-2 text-lg font-medium text-highlighted">
          应用信息暂时走散了
        </p>
        <p class="mb-5 text-sm text-muted">
          请检查网络连接后重试
        </p>
        <div class="flex flex-wrap justify-center gap-3">
          <AppButton label="重新加载" icon="i-lucide-refresh-cw" color="primary" variant="soft" @click="loadApp({ bypassCache: true })" />
          <AppButton to="/apps" label="去浏览应用" icon="i-lucide-compass" color="neutral" variant="outline" />
        </div>
      </div>

      <!-- 未找到 / 已下架 -->
      <div v-else-if="!appData" class="ylf-empty-state ylf-rise mx-auto max-w-2xl rounded-[var(--ylf-radius-lg)] px-4 py-20 text-center">
        <span class="ylf-empty-cloud ylf-bob size-16!" aria-hidden="true">
          <Icon name="i-lucide-package-x" class="size-8" />
        </span>
        <p class="mb-2 text-lg font-medium text-highlighted">
          {{ removalReason ? '应用暂不可访问' : '找不到这个应用' }}
        </p>
        <p class="mb-5 text-sm text-muted">
          {{ removalReason || '它可能已下架、设为私有，或短名拼写有误' }}
        </p>
        <AppButton to="/apps" label="去浏览应用" icon="i-lucide-arrow-left" color="neutral" variant="outline" />
      </div>

      <!-- 无框编辑式应用详情 -->
      <div
        v-else-if="detailMeta"
        class="mx-auto max-w-5xl"
        :style="{ '--app-accent': detailMeta.accent }"
      >
        <!-- 顶部返回与所有者图标操作栏 -->
        <div class="flex flex-wrap items-center justify-between gap-3">
          <NuxtLink
            :to="backTarget.to"
            class="app-detail-back"
          >
            <Icon name="i-lucide-arrow-left" class="app-detail-back__icon size-4" aria-hidden="true" />
            <span>{{ backTarget.label }}</span>
          </NuxtLink>

          <div v-if="isOwner" class="flex shrink-0 items-center gap-1">
            <AppButton
              :to="`/u/${encodeURIComponent(appData.ownerLogin.toLowerCase())}/apps/${encodeURIComponent(appData.slug)}/edit`"
              icon="i-lucide-pencil"
              color="neutral"
              variant="ghost"
              size="icon-sm"
              aria-label="编辑应用"
              title="编辑应用"
            />
            <AppButton
              icon="i-lucide-trash-2"
              color="error"
              variant="ghost"
              size="icon-sm"
              aria-label="下架应用"
              title="下架应用"
              @click="showDeleteConfirm = true"
            />
          </div>
        </div>

        <!-- 无框产品发布主舞台 -->
        <AppDetailHero
          :app="appData"
          :summary="guide?.intro ?? guide?.summary"
          :meta="detailMeta"
          :show-support="!isFallbackRecord"
          @support-change="supportStats = $event"
          @loading-change="supportLoading = $event"
        />

        <!-- 渐隐 hairline 分隔线 -->
        <div class="app-detail-divider" aria-hidden="true" />

        <!-- 无框双栏排版 -->
        <div class="grid grid-cols-1 items-start gap-12 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-16">
          <!-- 左栏：多端下载 + 个性化落地展示 + 链接列表 + 内联统一账号说明 -->
          <div class="min-w-0 space-y-10">
            <AppClientDownloadsComponent
              v-if="detailMeta.clients.hasNativeClients"
              :meta="detailMeta"
              :app-name="appData.name"
            />

            <section v-if="guide" aria-labelledby="usage-question">
              <h2 id="usage-question" class="text-lg font-semibold text-highlighted">
                {{ guide.question }}
              </h2>
              <p class="mt-2 leading-7 text-muted">
                {{ guide.answer }}
              </p>
              <NuxtLink
                :to="getOfficialEntryPath(guide.related[0])"
                class="mt-3 inline-flex items-center gap-1 text-sm font-medium underline underline-offset-4 hover:text-highlighted"
              >
                {{ guide.related[1] }}
                <Icon name="i-lucide-arrow-right" class="size-4 shrink-0" aria-hidden="true" />
              </NuxtLink>
            </section>

            <AppLandingShowcase
              v-if="detailMeta.landing"
              :landing="detailMeta.landing"
              :meta="detailMeta"
              :app-name="appData.name"
            />

            <section aria-labelledby="links-title">
              <h2 id="links-title" class="app-detail-label">
                链接
              </h2>

              <ul v-if="serviceLinks.length" class="app-detail-links divide-y divide-[var(--ui-border-muted)]">
                <li
                  v-for="link in serviceLinks"
                  :key="link.key"
                  class="app-detail-link-row"
                  :class="{ 'is-flashed': flashedKey === link.key }"
                >
                  <a
                    :href="link.href"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="app-detail-link-row__anchor group"
                  >
                    <Icon :name="link.icon" class="size-4 shrink-0 text-muted transition-colors group-hover:text-highlighted" aria-hidden="true" />
                    <span class="shrink-0 text-sm font-medium text-highlighted">
                      {{ link.label }}
                    </span>
                    <span class="min-w-0 flex-1 truncate font-mono text-[0.8125rem] text-dimmed transition-colors group-hover:text-muted">
                      {{ link.display }}
                    </span>
                    <Icon
                      name="i-lucide-arrow-up-right"
                      class="app-detail-link-row__arrow size-4 shrink-0 text-muted"
                      aria-hidden="true"
                    />
                  </a>
                  <AppButton
                    v-if="link.copyable"
                    color="neutral"
                    variant="ghost"
                    size="icon-sm"
                    :icon="copiedField === 'url' ? 'i-lucide-check' : 'i-lucide-copy'"
                    :aria-label="copiedField === 'url' ? '已复制应用网址' : '复制应用网址'"
                    title="复制应用网址"
                    class="shrink-0"
                    @click="copyText(link.href, 'url', '已复制应用网址', link.key)"
                  />
                </li>
              </ul>

              <p v-else class="py-4 text-sm text-muted">
                暂未配置外部链接
              </p>

              <p v-if="detailMeta.isSso" class="app-detail-sso-note">
                <Icon name="i-lucide-shield-check" class="size-4 shrink-0 text-muted" aria-hidden="true" />
                <span>
                  支持云乐坊统一账号，一次登录即可在各应用间通行
                  <NuxtLink to="/docs/getting-started/account" class="ml-1.5 text-primary hover:underline">
                    了解机制
                  </NuxtLink>
                </span>
              </p>
            </section>
          </div>

          <!-- 右栏：无框 sticky 侧栏 -->
          <aside class="min-w-0 space-y-9 lg:sticky lg:top-24">
            <!-- 开发者 -->
            <section aria-labelledby="creator-title">
              <h2 id="creator-title" class="app-detail-label">
                开发者
              </h2>
              <div class="flex items-center justify-between gap-3">
                <NuxtLink
                  :to="`/u/${encodeURIComponent(appData.ownerLogin)}`"
                  class="group flex min-w-0 flex-1 items-center gap-3"
                >
                  <MemberAvatar
                    :user-id="creatorId"
                    :src="creatorProfile?.avatar"
                    :alt="creatorDisplayName"
                    size="md"
                    :is-member="creatorProfile?.isMember"
                  />
                  <div class="min-w-0">
                    <p class="truncate text-sm font-medium text-highlighted transition-colors group-hover:text-primary">
                      {{ creatorDisplayName }}
                    </p>
                    <p class="truncate text-xs text-dimmed">
                      @{{ appData.ownerLogin }}
                    </p>
                  </div>
                </NuxtLink>
                <FollowButton
                  v-if="!isOwner && creatorId"
                  :target-id="creatorId"
                  size="sm"
                />
              </div>
            </section>

            <!-- 支持 -->
            <section v-if="!isFallbackRecord" aria-labelledby="support-title">
              <h2 id="support-title" class="app-detail-label">
                支持
              </h2>
              <div v-if="supportLoading" class="ylf-shimmer h-5 w-36 rounded-md" />
              <p
                v-else-if="(supportStats?.totalCoins ?? 0) > 0 || (supportStats?.supporterCount ?? 0) > 0"
                class="text-sm text-muted tabular-nums"
              >
                <strong class="font-semibold text-highlighted">{{ supportStats?.totalCoins ?? 0 }}</strong> 云币
                <span class="mx-1 text-dimmed" aria-hidden="true">·</span>
                <strong class="font-semibold text-highlighted">{{ supportStats?.supporterCount ?? 0 }}</strong> 位支持者
                <span v-if="supportStats?.tippedByMe" class="ml-1.5 text-xs font-medium text-primary">· 已支持</span>
              </p>
              <p v-else class="text-sm text-dimmed">
                暂未收到投币
              </p>
            </section>

            <!-- 详情 -->
            <section aria-labelledby="facts-title">
              <h2 id="facts-title" class="app-detail-label">
                详情
              </h2>
              <dl class="app-detail-facts space-y-2.5 text-sm">
                <div class="flex items-center justify-between gap-4">
                  <dt class="text-dimmed">
                    短名
                  </dt>
                  <dd class="flex min-w-0 items-center gap-1">
                    <span class="truncate font-mono text-highlighted">
                      {{ appData.marketShortName || appData.slug }}
                    </span>
                    <button
                      type="button"
                      class="inline-flex size-6 shrink-0 items-center justify-center rounded text-dimmed transition-colors hover:bg-muted hover:text-highlighted"
                      :aria-label="copiedField === 'slug' ? '已复制短名' : '复制短名'"
                      title="复制短名"
                      @click="copyText(appData.marketShortName || appData.slug, 'slug', '已复制短名')"
                    >
                      <Icon :name="copiedField === 'slug' ? 'i-lucide-check' : 'i-lucide-copy'" class="size-3.5" aria-hidden="true" />
                    </button>
                  </dd>
                </div>

                <div v-if="detailMeta.tags.length" class="flex items-baseline justify-between gap-4">
                  <dt class="shrink-0 text-dimmed">
                    标签
                  </dt>
                  <dd class="text-right text-muted">
                    {{ detailMeta.tags.join('、') }}
                  </dd>
                </div>

                <div v-if="!detailMeta.isPublicListing" class="flex items-center justify-between gap-4">
                  <dt class="text-dimmed">
                    可见范围
                  </dt>
                  <dd class="font-medium text-highlighted">
                    {{ detailMeta.visibilityLabel }}
                  </dd>
                </div>

                <div class="flex items-center justify-between gap-4">
                  <dt class="text-dimmed">
                    创建
                  </dt>
                  <dd class="text-muted tabular-nums">
                    {{ formatAppDate(appData.createdAt) }}
                  </dd>
                </div>

                <div class="flex items-center justify-between gap-4">
                  <dt class="text-dimmed">
                    更新
                  </dt>
                  <dd class="text-muted tabular-nums">
                    {{ formatAppDate(appData.updatedAt) }}
                  </dd>
                </div>
              </dl>
            </section>
          </aside>
        </div>

        <AppReviews
          v-if="appData.isPublic && detailMeta.isPublicListing && !isFallbackRecord"
          :key="`${appData._id}-${user?.id}`"
          :app-key="appData.marketShortName || appData._id"
          class="mt-10 sm:mt-12"
        />

        <!-- 底部推荐发现 -->
        <section v-if="relatedApps.length" class="app-detail-related mt-8 sm:mt-10" aria-labelledby="related-apps-title">
          <div class="mb-4 flex items-center justify-between gap-3">
            <h2 id="related-apps-title" class="app-detail-label mb-0!">
              更多应用
            </h2>
            <NuxtLink
              to="/apps"
              class="inline-flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-highlighted"
            >
              全部应用
              <Icon name="i-lucide-arrow-right" class="size-3.5" aria-hidden="true" />
            </NuxtLink>
          </div>

          <div class="grid gap-x-6 lg:grid-cols-3">
            <AppDiscoveryCard
              v-for="item in relatedApps"
              :key="item._id"
              :app="item"
              compact
            />
          </div>
        </section>

        <!-- 删除确认弹窗 -->
        <AppModal v-model:open="showDeleteConfirm" title="确认下架应用">
          <template #content>
            <div class="space-y-4 p-6">
              <div class="flex items-center gap-3">
                <span
                  class="ylf-dopa-tile flex size-10 shrink-0 items-center justify-center rounded-[var(--ylf-radius)]"
                  style="--tile: var(--ylf-status-danger-text)"
                  aria-hidden="true"
                >
                  <Icon name="i-lucide-alert-triangle" class="size-5" />
                </span>
                <h3 class="text-lg font-semibold text-highlighted">
                  确认下架应用
                </h3>
              </div>
              <p class="text-sm leading-relaxed text-muted">
                确定要下架应用 <strong class="text-highlighted">{{ appData.name }}</strong> 吗？应用短名仍会保留，之后可以重新上架。
              </p>
              <div class="flex justify-end gap-3 pt-1">
                <AppButton
                  label="取消"
                  color="neutral"
                  variant="outline"
                  @click="showDeleteConfirm = false"
                />
                <AppButton
                  label="确认下架"
                  color="error"
                  :loading="deleting"
                  @click="handleDelete"
                />
              </div>
            </div>
          </template>
        </AppModal>
      </div>
    </AppContainer>
  </div>
</template>

<style scoped>
.app-detail-page {
  /* clip 不会创建滚动容器，保留桌面端侧栏的 sticky 行为。 */
  overflow-x: clip;
}

.app-detail-back {
  display: inline-flex;
  min-height: 2.5rem;
  align-items: center;
  gap: 0.4rem;
  color: var(--ui-text-dimmed);
  font-size: 0.8125rem;
  font-weight: 500;
  transition: color var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.app-detail-back:hover {
  color: var(--ui-text-highlighted);
}

.app-detail-back__icon {
  transition: translate var(--ylf-duration-slow) var(--ylf-ease-spring);
}

.app-detail-back:hover .app-detail-back__icon {
  translate: -3px 0;
}

.app-detail-divider {
  height: 1px;
  margin-block: 0 3rem;
  background: linear-gradient(90deg, transparent, var(--ui-border), transparent);
}

@media (min-width: 640px) {
  .app-detail-divider {
    margin-bottom: 3.5rem;
  }
}

.app-detail-label,
:deep(.app-detail-label) {
  margin-bottom: 0.9rem;
  color: var(--ui-text-highlighted);
  font-family: var(--ylf-font-heading);
  font-size: 1rem;
  font-weight: 650;
  line-height: 1.5;
}

.app-detail-links {
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--ui-border-muted);
  border-bottom: 1px solid var(--ui-border-muted);
}

.app-detail-link-row {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  transition: background-color var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.app-detail-link-row.is-flashed {
  background: color-mix(in srgb, var(--app-accent) 6%, transparent);
}

.app-detail-link-row__anchor {
  display: flex;
  min-height: 3.25rem;
  min-width: 0;
  flex: 1;
  align-items: center;
  gap: 0.75rem;
  padding-inline: 0.35rem;
  border-radius: var(--ylf-radius-sm);
  transition: background-color var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.app-detail-link-row__anchor:hover {
  background: var(--ylf-surface-hover);
}

.app-detail-link-row__arrow {
  transition:
    opacity var(--ylf-duration-fast) var(--ylf-ease-standard),
    translate var(--ylf-duration-fast) var(--ylf-ease-standard);
}

@media (hover: hover) and (pointer: fine) {
  .app-detail-link-row__arrow {
    opacity: 0;
    translate: -4px 2px;
  }

  .app-detail-link-row__anchor:hover .app-detail-link-row__arrow {
    opacity: 1;
    translate: 0 0;
  }
}

.app-detail-sso-note {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  margin-top: 1.25rem;
  color: var(--ui-text-dimmed);
  font-size: 0.8125rem;
  line-height: 1.6;
}

.app-detail-related {
  content-visibility: auto;
  contain-intrinsic-size: auto 260px;
}

@media (prefers-reduced-motion: reduce) {
  .app-detail-back,
  .app-detail-back__icon,
  .app-detail-link-row,
  .app-detail-link-row__anchor,
  .app-detail-link-row__arrow {
    transition: none;
  }

  .app-detail-back:hover .app-detail-back__icon,
  .app-detail-link-row__anchor:hover .app-detail-link-row__arrow {
    translate: none;
  }
}
</style>
