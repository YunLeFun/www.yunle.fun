<script setup lang="ts">
import type { AppRecord } from '~/types/app'
import type { ExplorerApp, ExplorerCategoryFilter } from '~/types/app-explorer'
import type { ExploreScope, UnifiedExploreItem } from '~/utils/app-catalog'
import { computed, onBeforeUnmount, onMounted, shallowRef, useId, useTemplateRef, watch } from 'vue'
import { CURATED_PRODUCT_GROUPS } from '#shared/config/products'
import AppCloudFlight from '~/components/apps/AppCloudFlight.vue'
import AppDiscoveryGrid from '~/components/apps/AppDiscoveryGrid.vue'
import AppExplorerIcon from '~/components/apps/AppExplorerIcon.vue'
import AppFlightLink from '~/components/apps/AppFlightLink.vue'
import MarketNav from '~/components/apps/MarketNav.vue'
import { useSsoAccountState } from '~/composables/useSsoAccountState'
import { isFallbackAppRecord } from '~/config/app-landings'
import { ssoExplorerApps } from '~/config/sso-explorer'
import {
  buildProductCatalogItems,
  buildUnifiedExploreItems,
  filterCloudApps,
  filterUnifiedExploreItems,
  isSsoCatalogApp,
} from '~/utils/app-catalog'
import { resolveAppEntry } from '~/utils/app-detail'
import { getExplorerCategories, normalizeExplorerApps } from '~/utils/app-explorer'
import { getAppDetailPath } from '~/utils/appRoutes'
import { seedOfficialAppsCache } from '~/utils/public-apps-client'
import { resolveFinanceOrigin } from '~/utils/yunle-finance-http'

type QuickFilter = 'all' | 'featured' | 'sso'

const route = useRoute()
const router = useRouter()
const config = useRuntimeConfig()
const apiOrigin = resolveFinanceOrigin(config.public.financeOrigin).replace(/\/+$/, '')
const { getOfficialApps, getRemovedCuratedSlugs } = usePublicApps()
const { recordLaunch } = useCloudHome()
const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
const mounted = useMounted()
const accountState = useSsoAccountState('/apps')
const cloudSection = useTemplateRef<HTMLElement>('cloudSection')
const searchId = `apps-search-${useId()}`

if (apiOrigin) {
  useHead({
    link: [{ rel: 'preconnect', href: apiOrigin, crossorigin: '' }],
  })
}

const lastClientFetchedAt = useState<number>('apps:official-apps:fetchedAt', () => 0)
const removedCuratedSlugs = useState<string[]>('apps:removed-curated-slugs', () => [])
let forceFreshNext = false

const appsAsync = useAsyncData<AppRecord[]>(
  'apps:official-apps',
  async () => {
    const bypassCache = forceFreshNext
    forceFreshNext = false
    try {
      const result = await getOfficialApps({ bypassCache })
      // `/v1/apps/public` 仅返回已上架记录，缺席的精装短名需单独探测是否已下架/暂停。
      removedCuratedSlugs.value = await getRemovedCuratedSlugs(result)
      if (import.meta.client)
        lastClientFetchedAt.value = Date.now()
      return result
    }
    catch (err) {
      removedCuratedSlugs.value = []
      if (import.meta.server)
        return []
      throw err
    }
  },
  {
    default: () => [],
  },
)
if (import.meta.server)
  await appsAsync

const rawCatalogApps = computed(() => appsAsync.data.value ?? [])
const realApps = computed(() =>
  rawCatalogApps.value.filter(app =>
    app.isPublic && !(app.publicationStatus && (app.publicationStatus === 'delisted' || app.publicationStatus === 'suspended')),
  ),
)
const loading = computed(() => appsAsync.status.value === 'pending' && !rawCatalogApps.value.length)
const error = computed(() =>
  !realApps.value.length && appsAsync.error.value
    ? '云端应用暂时走散了，请稍后重试。'
    : null,
)

// 旗舰产品展示层（传入完整原始记录及下架探测结果，缺省 fallback 仅用于展示且绝不写入缓存）
const publicConfig = computed(() => config.public as Record<string, unknown>)
const flagshipProducts = computed(() => buildProductCatalogItems(rawCatalogApps.value, publicConfig.value, {
  removedSlugs: removedCuratedSlugs.value,
}))
const flagshipBySlug = computed(() => new Map(flagshipProducts.value.map(item => [item.slug, item])))
const flagshipIconBySlug = computed(() => {
  const normalized = normalizeExplorerApps(flagshipProducts.value.map(item => item.record))
  return new Map(normalized.map((app, index) => [flagshipProducts.value[index]!.slug, app]))
})
const groupedFlagships = computed(() =>
  CURATED_PRODUCT_GROUPS
    .map(group => ({
      ...group,
      items: group.slugs
        .map(slug => flagshipBySlug.value.get(slug))
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
    }))
    .filter(group => group.items.length > 0),
)

// 云端轻应用广场（严格排除 7 个旗舰及仅客户端应用，零重叠）
const cloudApps = computed(() => normalizeExplorerApps(filterCloudApps(realApps.value)))
const categories = computed(() => getExplorerCategories(cloudApps.value))

// 跨分层统一检索数据集（传入完整原始记录及下架探测结果，确保下架/暂停产品的别名也被屏蔽）
const unifiedItems = computed(() => buildUnifiedExploreItems(rawCatalogApps.value, publicConfig.value, {
  removedSlugs: removedCuratedSlugs.value,
}))

function readQueryString(key: string): string {
  const raw = route.query[key]
  return typeof raw === 'string' ? raw : ''
}

function parseScope(value: string): ExploreScope {
  return value === 'products' || value === 'apps' ? value : 'all'
}

function parseQuickFilter(value: string): QuickFilter {
  return value === 'featured' || value === 'sso' ? value : 'all'
}

const query = shallowRef(readQueryString('q'))
const scope = shallowRef<ExploreScope>(parseScope(readQueryString('scope')))
const selectedCategory = shallowRef<ExplorerCategoryFilter>(
  (readQueryString('category') || 'all') as ExplorerCategoryFilter,
)
const quickFilter = shallowRef<QuickFilter>(parseQuickFilter(readQueryString('filter')))
const spotlightApp = shallowRef<ExplorerApp | null>(null)

const isSearching = computed(() => Boolean(query.value.trim()))

const matchedAll = computed(() => filterUnifiedExploreItems(unifiedItems.value, query.value, 'all'))
const matchedProducts = computed(() => matchedAll.value.filter(item => item.catalogKind === 'product'))
const matchedApps = computed(() => matchedAll.value.filter(item => item.catalogKind === 'app'))
const visibleResults = computed(() => {
  if (scope.value === 'products')
    return matchedProducts.value
  if (scope.value === 'apps')
    return matchedApps.value
  return matchedAll.value
})

const filteredCloudApps = computed(() =>
  cloudApps.value.filter((app) => {
    if (quickFilter.value === 'featured' && !app.featured)
      return false
    if (quickFilter.value === 'sso' && !isSsoCatalogApp(app.marketShortName || app.slug))
      return false
    if (selectedCategory.value !== 'all' && app.category !== selectedCategory.value)
      return false
    return true
  }),
)

const hasCloudFilters = computed(() =>
  selectedCategory.value !== 'all' || quickFilter.value !== 'all',
)

const spotlightUrl = computed(() => spotlightApp.value ? resolveAppEntry(spotlightApp.value).primaryUrl : null)

const quickIntents = [
  '管理待办',
  '做菜灵感',
  '和朋友玩',
  '博客评论',
] as const

function serializeFilterQuery(state: { q: string, scope: ExploreScope, category: string, filter: QuickFilter }): string {
  return JSON.stringify([state.q, state.q ? state.scope : 'all', state.category, state.filter])
}

let pendingQueryKey: string | null = null
let querySyncSeq = 0

watch([query, scope, selectedCategory, quickFilter], ([q, nextScope, category, filter]) => {
  if (!import.meta.client)
    return
  const trimmed = q.trim()
  const nextQuery: Record<string, string> = {}
  if (trimmed)
    nextQuery.q = trimmed
  if (trimmed && nextScope !== 'all')
    nextQuery.scope = nextScope
  if (category !== 'all')
    nextQuery.category = category
  if (filter !== 'all')
    nextQuery.filter = filter

  const currentQ = readQueryString('q')
  const currentScope = parseScope(readQueryString('scope'))
  const currentCategory = readQueryString('category') || 'all'
  const currentFilter = parseQuickFilter(readQueryString('filter'))
  const committedKey = serializeFilterQuery({
    q: currentQ,
    scope: currentScope,
    category: currentCategory,
    filter: currentFilter,
  })
  const nextKey = serializeFilterQuery({
    q: trimmed,
    scope: nextScope,
    category,
    filter,
  })
  if ((pendingQueryKey ?? committedKey) === nextKey)
    return

  const seq = ++querySyncSeq
  pendingQueryKey = nextKey
  void router.replace({ query: nextQuery }).finally(() => {
    if (seq === querySyncSeq)
      pendingQueryKey = null
  })
})

watch(() => route.query, () => {
  const nextQ = readQueryString('q')
  const nextScope = parseScope(readQueryString('scope'))
  const nextCategory = (readQueryString('category') || 'all') as ExplorerCategoryFilter
  const nextFilter = parseQuickFilter(readQueryString('filter'))
  const committedKey = serializeFilterQuery({
    q: nextQ,
    scope: nextScope,
    category: nextCategory,
    filter: nextFilter,
  })
  if (pendingQueryKey !== null) {
    if (committedKey !== pendingQueryKey)
      return
    pendingQueryKey = null
  }
  if (query.value !== nextQ)
    query.value = nextQ
  if (scope.value !== nextScope)
    scope.value = nextScope
  if (selectedCategory.value !== nextCategory)
    selectedCategory.value = nextCategory
  if (quickFilter.value !== nextFilter)
    quickFilter.value = nextFilter
})

watch(filteredCloudApps, (list) => {
  if (spotlightApp.value && !list.some(app => app._id === spotlightApp.value?._id))
    spotlightApp.value = null
})

function applyIntent(label: string) {
  const keywordMap: Record<string, string> = {
    管理待办: '待办',
    做菜灵感: '菜谱',
    和朋友玩: '联机',
    博客评论: '评论',
  }
  query.value = keywordMap[label] ?? label
  scope.value = 'all'
}

function clearSearch() {
  query.value = ''
  scope.value = 'all'
  document.getElementById(searchId)?.focus()
}

function clearCloudFilters() {
  selectedCategory.value = 'all'
  quickFilter.value = 'all'
}

// 仅在用户点击时抽取，避免 SSR 与 hydration 随机数不一致。
function pickRandomApp() {
  const candidates = filteredCloudApps.value
  if (!candidates.length) {
    spotlightApp.value = null
    return
  }
  const pool = candidates.length > 1 && spotlightApp.value
    ? candidates.filter(app => app._id !== spotlightApp.value?._id)
    : candidates
  const index = Math.floor(Math.random() * pool.length)
  spotlightApp.value = pool[index] ?? null
}

function trackLaunch(app: Pick<AppRecord, '_id'>) {
  if (isFallbackAppRecord(app))
    return
  void recordLaunch(app._id)
  trackCloudAchievement({ kind: 'explore', appId: app._id })
}

function handleResultLaunch(item: UnifiedExploreItem) {
  if (item.isFallback)
    return
  trackLaunch(item)
}

function scrollToCloudGrid() {
  cloudSection.value?.focus({ preventScroll: true })
  cloudSection.value?.scrollIntoView({
    behavior: prefersReducedMotion.value ? 'auto' : 'smooth',
    block: 'start',
  })
}

async function loadApps() {
  forceFreshNext = true
  await appsAsync.refresh()
}

const title = '应用｜官方旗舰产品与云端轻应用'
const description = '浏览云乐坊的官方旗舰产品、开发者服务与打开即用的云端小应用。涵盖云待办、云食册、云生、云绘、云造、云匣、云言及数十款在线小工具与小游戏。'

useSeoMeta({
  title,
  description,
  ogTitle: `${title} · 云乐坊`,
  ogDescription: description,
})

let idleHandle: number | undefined
let fallbackTimer: number | undefined
const REVALIDATE_TTL_MS = 60_000

onMounted(() => {
  if (!realApps.value.length) {
    if (!appsAsync.error.value && appsAsync.status.value !== 'pending')
      void loadApps()
    return
  }

  seedOfficialAppsCache(realApps.value)
  if (Date.now() - lastClientFetchedAt.value < REVALIDATE_TTL_MS)
    return

  const runRevalidate = () => {
    void loadApps()
  }
  if (typeof window.requestIdleCallback === 'function')
    idleHandle = window.requestIdleCallback(runRevalidate, { timeout: 4000 })
  else
    fallbackTimer = window.setTimeout(runRevalidate, 1500)
})

onBeforeUnmount(() => {
  if (idleHandle !== undefined && typeof window.cancelIdleCallback === 'function')
    window.cancelIdleCallback(idleHandle)
  if (fallbackTimer !== undefined)
    window.clearTimeout(fallbackTimer)
})
</script>

<template>
  <div class="apps-hub-page">
    <AppContainer class="apps-hub-page__sky">
      <header class="apps-hub-page__header">
        <div class="flex flex-wrap items-center gap-x-1.5 sm:gap-x-3">
          <h1 class="ylf-display ylf-hero-shadow apps-hub-page__title">
            应用
          </h1>
          <AppFlightLink v-if="!isSearching" />
        </div>
        <p class="ylf-hero-shadow col-span-full text-sm sm:text-base">
          官方旗舰产品、开发者服务<span class="inline-block">与打开即玩的云端应用。</span>
        </p>

        <AppDisclosure label="应用服务" align="end" class="apps-hub-page__services">
          <template #trigger>
            应用服务
            <Icon name="i-lucide-chevron-down" class="size-3.5 group-open:rotate-180" aria-hidden="true" />
          </template>
          <template #default="{ select }">
            <MarketNav menu @select="select" />
          </template>
        </AppDisclosure>
        <section class="apps-search" aria-label="搜索全部应用">
          <label :for="searchId" class="sr-only">搜索旗舰产品、云应用或用途</label>
          <AppInput
            :id="searchId"
            v-model="query"
            type="search"
            icon="i-lucide-search"
            size="xl"
            placeholder="搜索产品、云应用、用途或技术栈…"
            class="apps-search__field"
            @keydown.esc="!$event.isComposing && clearSearch()"
          >
            <template v-if="isSearching" #trailing>
              <button type="button" class="apps-search__clear" @click="clearSearch">
                清除
              </button>
            </template>
          </AppInput>

          <div v-if="!isSearching" class="apps-search__intents" role="group" aria-label="常用搜索词">
            <button
              v-for="intent in quickIntents"
              :key="intent"
              type="button"
              class="apps-intent-chip"
              @click="applyIntent(intent)"
            >
              {{ intent }}
            </button>
          </div>
        </section>
      </header>
    </AppContainer>

    <AppContainer class="apps-hub-page__container">
      <div v-if="error && isSearching" role="alert" class="ylf-card flex flex-wrap items-center justify-between gap-3 rounded-[var(--ylf-radius-lg)] p-4">
        <span class="text-sm text-muted">{{ error }}</span>
        <AppButton
          data-testid="retry-apps"
          label="重新加载"
          icon="i-lucide-refresh-cw"
          size="sm"
          @click="loadApps"
        />
      </div>

      <!-- 搜索态：收起旗舰展示、直飞推荐与榜单，集中展示跨分层结果 -->
      <section v-if="isSearching" class="apps-results" aria-label="搜索结果" data-testid="apps-search-results">
        <div class="apps-results__tabs" role="group" aria-label="结果范围">
          <button
            v-for="tab in ([
              { id: 'all', label: '全部', count: matchedAll.length },
              { id: 'products', label: '旗舰产品', count: matchedProducts.length },
              { id: 'apps', label: '云应用', count: matchedApps.length },
            ] as const)"
            :key="tab.id"
            type="button"
            :data-scope="tab.id"
            :aria-pressed="scope === tab.id"
            class="apps-pill"
            @click="scope = tab.id"
          >
            {{ tab.label }}
            <span class="ml-1 tabular-nums opacity-75">{{ tab.count }}</span>
          </button>
        </div>

        <div v-if="!visibleResults.length" class="ylf-card rounded-[var(--ylf-radius-lg)] px-6 py-12 text-center">
          <p class="text-base font-semibold text-highlighted">
            没有找到匹配「{{ query.trim() }}」的内容
          </p>
          <p class="mt-1.5 text-sm text-muted">
            试试换个更简短的关键词，或切换结果范围。
          </p>
          <AppButton label="清除搜索" color="neutral" variant="soft" class="mt-4" @click="clearSearch" />
        </div>

        <div v-else class="divide-y divide-[var(--ui-border-muted)]">
          <article
            v-for="item in visibleResults"
            :key="item.canonicalSlug"
            class="apps-result-row"
            :data-kind="item.catalogKind"
          >
            <NuxtLink :to="item.canonicalPath" class="apps-result-row__main">
              <AppExplorerIcon :app="item" class="size-12 shrink-0 rounded-[14px]" />
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="truncate text-base font-semibold text-highlighted">
                    {{ item.name }}
                  </h2>
                  <AppBadge
                    :label="item.catalogKind === 'product' ? '旗舰' : (item.hasWebEntry ? '云应用' : '仅客户端')"
                    :color="item.catalogKind === 'product' ? 'primary' : 'neutral'"
                    variant="subtle"
                    size="xs"
                  />
                </div>
                <p class="mt-0.5 truncate text-sm text-muted">
                  {{ item.tagline || item.description || item.categoryLabel }}
                </p>
              </div>
            </NuxtLink>

            <a
              v-if="item.catalogKind === 'app' && item.hasWebEntry && item.primaryUrl"
              :href="item.primaryUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="apps-result-row__action"
              @click="handleResultLaunch(item)"
            >
              打开
              <Icon name="i-lucide-external-link" class="size-3.5" aria-hidden="true" />
            </a>
            <NuxtLink v-else :to="item.canonicalPath" class="apps-result-row__action">
              查看详情
              <Icon name="i-lucide-arrow-right" class="size-3.5" aria-hidden="true" />
            </NuxtLink>
          </article>
        </div>
      </section>

      <!-- 默认态：单轨分层展示（旗舰产品 → 云端直飞 → 云端轻应用广场 → 支持榜） -->
      <template v-else>
        <section class="apps-flagship" aria-labelledby="apps-flagship-title" data-testid="apps-flagship-section">
          <div class="space-y-1">
            <h2 id="apps-flagship-title" class="apps-section-title">
              官方旗舰产品
            </h2>
            <p class="text-sm text-balance text-muted">
              需要下载客户端、跨端同步或开发者接入的长期维护产品。
            </p>
          </div>

          <div class="space-y-10">
            <div
              v-for="group in groupedFlagships"
              :key="group.id"
              class="space-y-4"
            >
              <div class="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between">
                <h3 class="text-base font-semibold text-highlighted">
                  {{ group.label }}
                </h3>
                <p class="text-xs text-muted">
                  {{ group.description }}
                </p>
              </div>

              <div class="apps-flagship__grid">
                <article
                  v-for="item in group.items"
                  :key="item.slug"
                  class="ylf-card flagship-card"
                  :style="{ '--product-accent': item.meta.accent }"
                >
                  <div class="flagship-card__head">
                    <AppExplorerIcon
                      v-if="flagshipIconBySlug.get(item.slug)"
                      :app="flagshipIconBySlug.get(item.slug)!"
                      class="flagship-card__icon"
                    />
                    <div class="min-w-0 flex-1">
                      <div class="flex flex-wrap items-center gap-2">
                        <h4 class="text-lg font-semibold text-highlighted">
                          <NuxtLink :to="item.detailPath" class="hover:underline underline-offset-4">
                            {{ item.record.name }}
                          </NuxtLink>
                        </h4>
                        <AppBadge
                          v-if="item.landing.eyebrowTag"
                          :label="item.landing.eyebrowTag"
                          color="neutral"
                          variant="subtle"
                          size="xs"
                        />
                      </div>
                      <p class="mt-1.5 text-sm leading-relaxed text-balance text-muted">
                        {{ item.landing.tagline }}
                      </p>
                    </div>
                  </div>

                  <div v-if="item.badges.length" class="flagship-card__badges" aria-label="支持平台与交付形态">
                    <span
                      v-for="badge in item.badges"
                      :key="badge"
                      class="flagship-card__badge"
                    >
                      {{ badge }}
                    </span>
                  </div>

                  <div class="flagship-card__actions">
                    <AppButton
                      v-if="item.primaryCta.external && item.primaryCta.href"
                      :href="item.primaryCta.href"
                      target="_blank"
                      rel="noopener noreferrer"
                      :label="item.primaryCta.label"
                      :trailing-icon="item.primaryCta.icon"
                      size="sm"
                      @click="trackLaunch(item.record)"
                    />
                    <AppButton
                      v-else
                      :to="item.primaryCta.to || item.detailPath"
                      :label="item.primaryCta.label"
                      :icon="item.primaryCta.icon"
                      size="sm"
                    />

                    <AppButton
                      :to="item.detailPath"
                      label="了解详情"
                      color="neutral"
                      variant="outline"
                      size="sm"
                    />

                    <NuxtLink
                      v-if="item.changelogPath"
                      :to="item.changelogPath"
                      class="flagship-card__changelog"
                    >
                      更新日志
                    </NuxtLink>
                  </div>
                </article>
              </div>
            </div>
          </div>
        </section>

        <AppCloudFlight
          id="cloud-flight"
          tabindex="-1"
          :apps="ssoExplorerApps"
          :account="accountState"
          :reduced-motion="mounted && prefersReducedMotion"
          @scroll-to-grid="scrollToCloudGrid"
        />

        <section ref="cloudSection" tabindex="-1" class="apps-cloud" aria-labelledby="apps-cloud-title" data-testid="apps-cloud-section">
          <header class="flex flex-wrap items-end justify-between gap-3">
            <div class="space-y-1">
              <div class="flex items-baseline gap-2.5">
                <h2 id="apps-cloud-title" class="apps-section-title">
                  云端轻应用
                </h2>
                <span v-if="!loading && !error" class="text-xs text-muted tabular-nums">
                  {{ filteredCloudApps.length }} 个
                </span>
              </div>
              <p class="text-sm text-muted">
                打开浏览器即用，无需下载客户端。
              </p>
            </div>

            <AppButton
              data-testid="random-cloud-app"
              label="随机试试"
              icon="i-lucide-shuffle"
              color="neutral"
              variant="outline"
              size="sm"
              :disabled="!filteredCloudApps.length"
              @click="pickRandomApp"
            />
          </header>

          <div class="apps-cloud-toolbar" role="region" aria-label="筛选云端轻应用">
            <div class="flex items-center gap-1.5" role="group" aria-label="快捷筛选">
              <button
                v-for="item in ([
                  { id: 'all', label: '全部' },
                  { id: 'featured', label: '精选' },
                  { id: 'sso', label: '统一账号' },
                ] as const)"
                :key="item.id"
                type="button"
                :data-quick-filter="item.id"
                :aria-pressed="quickFilter === item.id"
                class="apps-pill"
                @click="quickFilter = item.id"
              >
                {{ item.label }}
              </button>
            </div>

            <div
              v-if="categories.length"
              class="apps-cloud-toolbar__categories"
              role="group"
              aria-label="应用分类"
            >
              <button
                type="button"
                data-category="all"
                :aria-pressed="selectedCategory === 'all'"
                class="apps-cat"
                @click="selectedCategory = 'all'"
              >
                全部分类
              </button>
              <button
                v-for="category in categories"
                :key="category.id"
                type="button"
                :data-category="category.id"
                :aria-pressed="selectedCategory === category.id"
                class="apps-cat"
                @click="selectedCategory = category.id"
              >
                {{ category.label }}
              </button>
            </div>
          </div>

          <section
            v-if="spotlightApp && spotlightUrl"
            class="ylf-card apps-spotlight"
            aria-live="polite"
            data-testid="cloud-app-spotlight"
          >
            <div class="flex min-w-0 items-center gap-3.5">
              <AppExplorerIcon :app="spotlightApp" class="size-12 shrink-0 rounded-[14px]" />
              <div class="min-w-0">
                <p class="text-xs font-medium text-primary">
                  为你随机挑了一个
                </p>
                <h3 class="truncate text-base font-semibold text-highlighted">
                  {{ spotlightApp.name }}
                </h3>
                <p class="truncate text-sm text-muted">
                  {{ spotlightApp.tagline || spotlightApp.description || spotlightApp.categoryLabel }}
                </p>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <AppButton
                :href="spotlightUrl"
                target="_blank"
                rel="noopener noreferrer"
                label="立即打开"
                trailing-icon="i-lucide-external-link"
                size="sm"
                @click="trackLaunch(spotlightApp)"
              />
              <AppButton
                :to="getAppDetailPath(spotlightApp)"
                label="详情"
                color="neutral"
                variant="outline"
                size="sm"
              />
              <AppButton
                label="换一个"
                icon="i-lucide-refresh-cw"
                color="neutral"
                variant="ghost"
                size="sm"
                :disabled="filteredCloudApps.length <= 1"
                @click="pickRandomApp"
              />
            </div>
          </section>

          <AppDiscoveryGrid
            :apps="filteredCloudApps"
            :loading="loading"
            :error="error"
            :has-filters="hasCloudFilters"
            @retry="loadApps"
            @clear="clearCloudFilters"
          />
        </section>

        <LazyAppTipLeaderboard
          v-if="realApps.length"
          :apps="realApps"
          :limit="10"
          hydrate-on-visible
          class="apps-leaderboard"
        />
      </template>
    </AppContainer>
  </div>
</template>

<style scoped>
.apps-hub-page {
  display: contents;
}

.apps-hub-page__sky {
  grid-area: 1 / 1;
  z-index: 1;
  padding-block: clamp(1.375rem, 2.4vw, 2.25rem);
}

.apps-hub-page__container,
.apps-flagship,
.apps-cloud,
.apps-results {
  grid-template-columns: minmax(0, 1fr);
}

.apps-hub-page__container {
  display: grid;
  gap: 2rem;
  padding-top: clamp(1.25rem, 2vw, 1.625rem);
  padding-bottom: 5.5rem;
}

.apps-hub-page__header {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.375rem;
  color: #fff;
}

.apps-hub-page__sky:has(details[open]) {
  z-index: 20;
}

.apps-hub-page__title {
  flex-shrink: 0;
  white-space: nowrap;
  color: #fff;
  font-size: clamp(2rem, 1.6rem + 1.9vw, 3.25rem);
  letter-spacing: 0.02em;
}

.apps-hub-page__services {
  grid-area: 1 / 2;
}

.apps-hub-page__services :deep(.app-disclosure__trigger) {
  color: #fff;
  text-shadow: 0 1px 8px rgb(6 40 88 / 45%);
}

.apps-hub-page__services :deep(.app-disclosure__trigger:hover),
.apps-hub-page__services[open] :deep(.app-disclosure__trigger) {
  background: rgb(255 255 255 / 16%);
  color: #fff;
}

.apps-search {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
  margin-top: 1.125rem;
}

@media (min-width: 768px) {
  .apps-search {
    width: 48%;
  }
}

.apps-search__field {
  height: 3rem;
  border-radius: 0.9375rem;
  background: var(--ylf-c-surface-raised);
  border-color: transparent;
  box-shadow: 0 5px 16px rgb(7 35 91 / 12%);
  color: var(--ui-text-highlighted);
}

.apps-search__field:focus-within {
  outline: 2px solid white;
  outline-offset: 3px;
}

.apps-search__field :deep(input) {
  font-size: 1rem;
}

.apps-search__field :deep(input::-webkit-search-cancel-button) {
  display: none;
}

.apps-search__field :deep([data-align='inline-start']) {
  padding-left: 1rem;
  font-size: 1.25rem;
}

.apps-search__field :deep(.iconify) {
  width: 1.2rem;
  height: 1.2rem;
}

.apps-search__clear {
  padding-inline: 0.75rem;
  min-height: 2.5rem;
  font-weight: 600;
  color: var(--ui-primary);
  cursor: pointer;
  white-space: nowrap;
}

.apps-search__intents {
  display: flex;
  flex-wrap: wrap;
  gap: clamp(0.375rem, 1vw, 0.875rem);
}

.apps-intent-chip {
  min-height: 2.25rem;
  border-radius: 9999px;
  border: 1px solid rgb(255 255 255 / 26%);
  background: rgb(255 255 255 / 8%);
  padding-inline: clamp(0.625rem, 1.2vw, 1.125rem);
  font-size: 0.875rem;
  font-weight: 500;
  color: white;
  cursor: pointer;
  transition:
    background-color var(--ylf-duration-fast) var(--ylf-ease-standard),
    color var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.apps-intent-chip:is(:hover, :focus-visible) {
  background: white;
  color: #174a91;
}

@media (max-width: 420px) {
  .apps-search__intents {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .apps-intent-chip {
    padding-inline: 0.125rem;
    font-size: 0.8125rem;
  }
}

@media (max-width: 359px) {
  .apps-search__field :deep([data-align='inline-start']) {
    padding-left: 0.625rem;
  }

  .apps-search__field :deep(input::placeholder) {
    font-size: 0.8125rem;
  }
}

.apps-section-title {
  font-family: var(--ylf-font-heading);
  font-size: clamp(1.35rem, 2.1vw, 1.7rem);
  font-weight: 650;
}

.apps-flagship {
  display: grid;
  gap: 1.5rem;
}

.apps-flagship__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 21rem), 1fr));
  gap: 1.15rem;
}

.flagship-card {
  display: flex;
  container-type: inline-size;
  flex-direction: column;
  gap: 0.95rem;
  border-radius: var(--ylf-radius-lg);
  padding: 1.3rem;
  transition:
    border-color var(--ylf-duration-fast) var(--ylf-ease-standard),
    box-shadow var(--ylf-duration-fast) var(--ylf-ease-standard),
    translate var(--ylf-duration-slow) var(--ylf-ease-spring);
}

@media (hover: hover) and (pointer: fine) {
  .flagship-card:hover {
    border-color: color-mix(in srgb, var(--product-accent, var(--ui-primary)) 32%, var(--ui-border));
    box-shadow: var(--ylf-paper-card-shadow-hover);
    translate: 0 -2px;
  }
}

.flagship-card__head {
  display: flex;
  align-items: flex-start;
  gap: 0.95rem;
}

.flagship-card__head :deep(.ylf-badge) {
  max-width: 100%;
  white-space: normal;
  text-wrap: balance;
}

.flagship-card__icon {
  width: 3.5rem;
  height: 3.5rem;
  flex-shrink: 0;
  border-radius: 22.37%;
}

.flagship-card__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.flagship-card__badge {
  border-radius: 9999px;
  border: 1px solid var(--ui-border-muted);
  background: var(--ui-bg-muted);
  padding: 0.15rem 0.55rem;
  font-size: 0.75rem;
  color: var(--ui-text-muted);
}

.flagship-card__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
  margin-top: auto;
  padding-top: 0.25rem;
}

.flagship-card__changelog {
  margin-left: auto;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
  transition: color var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.flagship-card__changelog:hover {
  color: var(--ui-primary);
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

@container (max-width: 17rem) {
  .flagship-card__actions {
    gap: 0.375rem;
  }

  .flagship-card__actions :deep([data-slot='button']) {
    padding-inline: 0.5rem;
  }

  .flagship-card__changelog {
    font-size: 0.75rem;
  }
}

@media (max-width: 375px) {
  .apps-hub-page__services :deep(.app-disclosure__trigger) {
    padding-inline: 0.25rem;
    font-size: 0.8125rem;
  }

  .flagship-card {
    padding: 1rem;
  }
}

.apps-cloud {
  display: grid;
  gap: 1rem;
  scroll-margin-top: 5rem;
}

.apps-cloud-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1.25rem;
  border-bottom: 1px solid var(--ui-border-muted);
  padding-bottom: 0.75rem;
}

@media (min-width: 768px) {
  .apps-cloud-toolbar {
    position: sticky;
    top: 4rem;
    z-index: 10;
    margin-inline: -0.75rem;
    padding: 0.65rem 0.75rem;
    border: 1px solid var(--ylf-liquid-tile-rim, var(--ui-border-muted));
    border-radius: var(--ylf-radius-lg);
    background: var(--ylf-glass-bg);
    backdrop-filter: var(--ylf-liquid-blur);
    -webkit-backdrop-filter: var(--ylf-liquid-blur);
  }
}

.apps-pill {
  min-height: 2rem;
  border-radius: 9999px;
  border: 1px solid var(--ui-border-muted);
  padding: 0 0.8rem;
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--ui-text-muted);
  cursor: pointer;
  transition:
    background-color var(--ylf-duration-fast) var(--ylf-ease-standard),
    border-color var(--ylf-duration-fast) var(--ylf-ease-standard),
    color var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.apps-pill[aria-pressed='true'] {
  border-color: transparent;
  background: var(--ylf-ink-bg, var(--ui-text-highlighted));
  color: var(--ylf-ink-fg, var(--ui-bg));
}

.apps-cloud-toolbar__categories {
  display: flex;
  align-items: center;
  gap: 0.875rem;
  overflow-x: auto;
  scrollbar-width: none;
}

.apps-cat {
  min-height: 2rem;
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--ui-text-muted);
  white-space: nowrap;
  cursor: pointer;
}

.apps-cat:hover,
.apps-cat[aria-pressed='true'] {
  color: var(--ui-primary);
}

.apps-cat[aria-pressed='true'] {
  font-weight: 600;
  box-shadow: inset 0 -2px currentColor;
}

.apps-spotlight {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  border-radius: var(--ylf-radius-lg);
  padding: 1rem 1.25rem;
}

@media (min-width: 640px) {
  .apps-spotlight {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
}

.apps-results {
  display: grid;
  gap: 1rem;
}

.apps-results__tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  border-bottom: 1px solid var(--ui-border-muted);
  padding-bottom: 0.75rem;
}

.apps-result-row {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding-block: 0.9rem;
}

.apps-result-row__main {
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  gap: 0.875rem;
}

.apps-result-row__action {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--ui-primary);
  white-space: nowrap;
}

.apps-result-row__action:hover {
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

.apps-leaderboard {
  margin-top: 0.5rem;
}

@media (prefers-reduced-motion: reduce) {
  .apps-intent-chip,
  .flagship-card,
  .flagship-card__changelog,
  .apps-pill {
    transition: none;
  }

  .flagship-card:hover {
    translate: none;
  }
}
</style>
