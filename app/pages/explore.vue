<script setup lang="ts">
import type { AppRecord } from '~/types/app'
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import AppDiscoveryGrid from '~/components/apps/AppDiscoveryGrid.vue'
import AppDiscoveryToolbar from '~/components/apps/AppDiscoveryToolbar.vue'
import AppExplorerHero from '~/components/apps/AppExplorerHero.vue'
import MarketNav from '~/components/apps/MarketNav.vue'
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

const title = '应用目录｜在线创作工具、生活应用与联机小游戏'
const description = '按分类或关键词浏览云乐坊应用，查看功能介绍和使用入口。试试用云食册查菜谱、用云待办管理任务，或在云乐坊间和朋友联机玩游戏。'

useSeoMeta({
  title,
  description,
  ogTitle: `${title} · 云乐坊`,
  ogDescription: description,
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
          <AppDisclosure label="应用服务" align="end" class="ml-auto">
            <template #trigger>
              应用服务
              <Icon name="i-lucide-chevron-down" class="size-3.5 group-open:rotate-180" aria-hidden="true" />
            </template>
            <template #default="{ select }">
              <MarketNav menu @select="select" />
            </template>
          </AppDisclosure>
        </header>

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
  padding-top: clamp(1.75rem, 4vw, 2.75rem);
  padding-bottom: 6rem;
}

.app-explorer-page__discovery {
  display: grid;
  scroll-margin-top: 5rem;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
  margin-top: clamp(1.5rem, 3vw, 2.5rem);
}

.app-explorer-page__section-header {
  display: flex;
  align-items: center;
  gap: 0.625rem;
}

.app-explorer-page__section-header:has(details[open]) {
  position: relative;
  z-index: 11;
}

.app-explorer-page__section-header h2 {
  font-family: var(--ylf-font-heading);
  font-size: clamp(1.375rem, 2.2vw, 1.75rem);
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
