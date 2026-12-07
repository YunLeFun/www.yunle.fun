<script setup lang="ts">
/**
 * 应用支持榜：按累计投币热度倒序展示。
 */
import type { LeaderboardItem } from '~/composables/useAppTips'
import type { AppRecord } from '~/types/app'
import { usePublicApps } from '~/composables/usePublicApps'
import { getAppDetailPath } from '~/utils/appRoutes'
import { resolveFinanceOrigin } from '~/utils/yunle-finance-http'

const props = withDefaults(defineProps<{
  limit?: number
  apps?: AppRecord[]
}>(), {
  limit: 10,
  apps: undefined,
})

const config = useRuntimeConfig()
const requestFetch = useRequestFetch()
const apiOrigin = resolveFinanceOrigin(config.public.financeOrigin).replace(/\/+$/, '')
const { getOfficialApps } = usePublicApps()

interface Row extends LeaderboardItem {
  name: string
  to: string
}

const rows = ref<Row[]>([])
const loading = ref(true)
const sectionRef = useTemplateRef<HTMLElement>('sectionRef')
let loaded = false

function buildStableCatalogIndex(catalog: readonly AppRecord[]): Map<string, AppRecord> {
  const stable = new Map<string, AppRecord>()
  for (const app of catalog) {
    if (app._id)
      stable.set(app._id, app)
    if (app.marketShortName) {
      stable.set(app.marketShortName, app)
      stable.set(app.marketShortName.toLowerCase(), app)
    }
  }
  return stable
}

function resolveFromCatalog(stable: Map<string, AppRecord>, appId: string): AppRecord | undefined {
  return stable.get(appId) ?? stable.get(appId.toLowerCase())
}

async function fetchPublicAppFallback(appId: string): Promise<AppRecord | null> {
  if (!apiOrigin)
    return null
  try {
    const res = await requestFetch<{ app?: AppRecord }>(
      `${apiOrigin}/v1/apps/public/${encodeURIComponent(appId)}`,
      { timeout: 5_000, retry: 0 },
    )
    return res?.app ?? null
  }
  catch {
    return null
  }
}

async function loadLeaderboard() {
  if (loaded)
    return
  loaded = true
  try {
    if (!apiOrigin)
      return
    const result = await requestFetch<{ items?: LeaderboardItem[] }>(
      `${apiOrigin}/v1/billing/tips/leaderboard`,
      { query: { limit: props.limit }, timeout: 5_000, retry: 0 },
    ).catch(() => null)
    const board = Array.isArray(result?.items) ? result.items : []
    if (!board.length) {
      rows.value = []
      return
    }
    const catalog = props.apps?.length
      ? props.apps
      : await getOfficialApps().catch(() => [] as AppRecord[])
    const catalogIndex = buildStableCatalogIndex(catalog)

    rows.value = await Promise.all(board.map(async (it): Promise<Row> => {
      const app = resolveFromCatalog(catalogIndex, it.appId)
        ?? await fetchPublicAppFallback(it.appId)
      return {
        ...it,
        name: app?.name || it.appId,
        to: getAppDetailPath(app || { slug: it.appId }),
      }
    }))
  }
  finally {
    loading.value = false
  }
}

if (typeof IntersectionObserver !== 'undefined') {
  const { stop } = useIntersectionObserver(
    sectionRef,
    ([entry]) => {
      if (entry?.isIntersecting) {
        stop()
        void loadLeaderboard()
      }
    },
    { rootMargin: '240px' },
  )
}

onMounted(() => {
  if (typeof IntersectionObserver === 'undefined')
    void loadLeaderboard()
})
</script>

<template>
  <section ref="sectionRef" class="space-y-3">
    <h2 class="text-lg font-semibold flex items-center gap-2">
      <Icon name="i-lucide-trophy" class="text-amber-500" />
      应用支持榜
    </h2>

    <div v-if="loading" class="flex justify-center py-6">
      <Icon name="i-lucide-loader-2" class="text-2xl text-muted animate-spin" />
    </div>

    <p v-else-if="rows.length === 0" class="text-sm text-muted py-4 text-center">
      还没有应用收到投币，去支持你喜欢的应用吧～
    </p>

    <ol v-else class="space-y-2">
      <li v-for="(row, i) in rows" :key="row.appId">
        <NuxtLink
          :to="row.to"
          class="ylf-interactive-card flex items-center gap-3 rounded-lg p-3"
        >
          <span
            class="w-6 text-center font-bold"
            :class="i < 3 ? 'text-amber-500' : 'text-muted'"
          >{{ i + 1 }}</span>
          <span class="flex-1 font-medium truncate">{{ row.name }}</span>
          <span class="inline-flex items-center gap-1 text-sm text-primary font-medium">
            <Icon name="i-lucide-coins" class="size-4" />
            {{ row.totalCoins }}
          </span>
          <span class="text-xs text-muted w-12 text-right">{{ row.supporterCount }} 人</span>
        </NuxtLink>
      </li>
    </ol>
  </section>
</template>
