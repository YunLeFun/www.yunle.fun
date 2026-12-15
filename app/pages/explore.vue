<script setup lang="ts">
import type { AppRecord } from '~/types/app'
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue'
import AppDiscoveryGrid from '~/components/apps/AppDiscoveryGrid.vue'
import AppDiscoveryToolbar from '~/components/apps/AppDiscoveryToolbar.vue'
import AppExplorerHero from '~/components/apps/AppExplorerHero.vue'
import { useAppExplorer } from '~/composables/useAppExplorer'
import { usePublicApps } from '~/composables/usePublicApps'
import { seedOfficialAppsCache } from '~/utils/public-apps-client'
import { resolveFinanceOrigin } from '~/utils/yunle-finance-http'

const gridSection = useTemplateRef<HTMLElement>('gridSection')
const config = useRuntimeConfig()
const apiOrigin = resolveFinanceOrigin(config.public.financeOrigin).replace(/\/+$/, '')
const { getOfficialApps } = usePublicApps()

if (apiOrigin) {
  useHead({
    link: [{ rel: 'preconnect', href: apiOrigin, crossorigin: '' }],
  })
}

const lastClientFetchedAt = useState<number>('explore:official-apps:fetchedAt', () => 0)
let forceFreshNext = false

const appsAsync = useAsyncData<AppRecord[]>(
  'explore:official-apps',
  async () => {
    const bypassCache = forceFreshNext
    forceFreshNext = false
    try {
      const result = await getOfficialApps({ bypassCache })
      if (import.meta.client)
        lastClientFetchedAt.value = Date.now()
      return result.filter(app => app.isPublic)
    }
    catch (err) {
      // 预渲染阶段上游偶发不可达时降级为空数组，客户端挂载后再自动重试，不阻塞构建。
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

const apps = computed(() => appsAsync.data.value ?? [])
const hydratedWithApps = apps.value.length > 0
const shouldAnimateCards = shallowRef(!hydratedWithApps)
const loading = computed(() => appsAsync.status.value === 'pending' && !apps.value.length)
const error = computed(() =>
  !apps.value.length && appsAsync.error.value
    ? '云端应用暂时走散了，请稍后重试。'
    : null,
)

const {
  query,
  selectedCategory,
  normalizedApps,
  filteredApps,
  categories,
  clearFilters,
} = useAppExplorer(apps)

const hasFilters = computed(() => Boolean(query.value) || selectedCategory.value !== 'all')

watch([query, selectedCategory], () => {
  shouldAnimateCards.value = true
})

useSeoMeta({
  title: '浏览应用',
  description: '探索云乐坊的创作工具、小游戏和日常应用，按分类或关键词找到你想用的应用。',
  ogTitle: '浏览应用 · 云乐坊',
  ogDescription: '乘云海列车发现应用，或按分类和关键词浏览云乐坊的公开应用。',
})

async function loadApps() {
  forceFreshNext = true
  await appsAsync.refresh()
}

function scrollToGrid() {
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  gridSection.value?.scrollIntoView({
    behavior: reducedMotion ? 'auto' : 'smooth',
    block: 'start',
  })
}

let idleHandle: number | undefined
let fallbackTimer: number | undefined

const EXPLORE_REVALIDATE_TTL_MS = 60_000

onMounted(() => {
  if (!apps.value.length) {
    if (!appsAsync.error.value && appsAsync.status.value !== 'pending')
      void loadApps()
    return
  }

  seedOfficialAppsCache(apps.value)
  if (Date.now() - lastClientFetchedAt.value < EXPLORE_REVALIDATE_TTL_MS)
    return

  // 预渲染数据已在首帧呈现，空闲时静默刷新最新列表而不阻塞首屏与 LCP。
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
  <div class="app-explorer-page">
    <AppContainer class="app-explorer-page__container">
      <AppExplorerHero
        :apps="normalizedApps"
        :loading="loading"
        @scroll-to-grid="scrollToGrid"
      />

      <section ref="gridSection" class="app-explorer-page__discovery" aria-labelledby="app-discovery-title">
        <header class="app-explorer-page__section-header">
          <h2 id="app-discovery-title">
            全部应用
          </h2>
          <span v-if="!loading && !error">{{ normalizedApps.length }} 个应用</span>
        </header>

        <nav class="mb-4 flex flex-wrap gap-2" aria-label="应用快捷入口">
          <AppButton to="/home" label="云居" icon="i-lucide-house" variant="soft" />
          <AppButton to="/charts/weekly" label="本周热门" icon="i-lucide-trophy" variant="soft" />
          <AppButton to="/recent" label="最近使用" icon="i-lucide-history" variant="soft" />
          <AppButton to="/apps" label="我的应用" icon="i-lucide-boxes" variant="soft" />
        </nav>
        <AppDiscoveryToolbar
          v-model:query="query"
          :selected-category="selectedCategory"
          :categories="categories"
          :result-count="filteredApps.length"
          @update:category="selectedCategory = $event"
        />

        <AppDiscoveryGrid
          :apps="filteredApps"
          :loading="loading"
          :error="error"
          :has-filters="hasFilters"
          :animate-entrance="shouldAnimateCards"
          @retry="loadApps"
          @clear="clearFilters"
        />
      </section>

      <LazyAppTipLeaderboard
        :apps="apps"
        :limit="10"
        hydrate-on-visible
        class="app-explorer-page__leaderboard"
      />
    </AppContainer>
  </div>
</template>

<style scoped>
.app-explorer-page {
  position: relative;
  isolation: isolate;
  /* clip 不会生成滚动容器，筛选栏的 sticky 才能生效。 */
  overflow-x: clip;
  min-height: 100vh;
  background: transparent;
}

.app-explorer-page__container {
  position: relative;
  z-index: 1;
  padding-top: clamp(2.5rem, 6vw, 4.5rem);
  padding-bottom: 6rem;
}

.app-explorer-page__discovery {
  display: grid;
  scroll-margin-top: 5rem;
  gap: 1.5rem;
  margin-top: clamp(4rem, 9vw, 7rem);
}

.app-explorer-page__section-header {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 1rem;
}

.app-explorer-page__section-header h2 {
  font-family: var(--ylf-font-heading);
  font-size: var(--ylf-type-headline);
  font-weight: 650;
  letter-spacing: -0.01em;
}

.app-explorer-page__section-header > span {
  color: var(--ui-text-muted);
  font-size: 0.82rem;
  white-space: nowrap;
}

.app-explorer-page__leaderboard {
  margin-top: clamp(3rem, 6vw, 5rem);
}
</style>
