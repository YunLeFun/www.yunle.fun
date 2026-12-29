<script setup lang="ts">
import type { ExplorerApp } from '~/types/app-explorer'
import { isFallbackAppRecord } from '~/config/app-landings'
import { isSsoCatalogApp } from '~/utils/app-catalog'
import { resolveAppEntry } from '~/utils/app-detail'
import { getAppDetailPath } from '~/utils/appRoutes'
import AppExplorerIcon from './AppExplorerIcon.vue'

const props = defineProps<{
  app: ExplorerApp
  compact?: boolean
}>()

const appUrl = computed(() => resolveAppEntry(props.app).primaryUrl)
const isSso = computed(() => isSsoCatalogApp(props.app.marketShortName || props.app.slug))
const { recordLaunch } = useCloudHome()

function launch() {
  if (isFallbackAppRecord(props.app))
    return
  void recordLaunch(props.app._id)
  trackCloudAchievement({ kind: 'explore', appId: props.app._id })
}
</script>

<template>
  <article class="app-discovery-card">
    <NuxtLink
      :to="getAppDetailPath(app)"
      class="app-discovery-card__detail"
      :aria-label="`${app.name}，查看详情`"
    >
      <AppExplorerIcon :app="app" />
      <div class="min-w-0">
        <h3 class="truncate text-base font-semibold text-highlighted">
          {{ app.name }}
        </h3>
        <p class="mt-0.5 truncate text-[0.8125rem] text-muted sm:text-sm">
          {{ app.tagline || app.description || app.categoryLabel }}
        </p>
        <p v-if="!compact" class="mt-1 hidden text-xs text-dimmed md:block">
          {{ app.categoryLabel }}<span v-if="app.featured"> · 精选</span><span v-if="isSso"> · 统一账号</span>
        </p>
      </div>
      <Icon v-if="!appUrl" name="i-lucide-chevron-right" class="ml-auto size-4 shrink-0 text-muted" aria-hidden="true" />
    </NuxtLink>
    <a
      v-if="appUrl"
      :href="appUrl"
      target="_blank"
      rel="noopener noreferrer"
      class="app-discovery-card__external-link"
      :aria-label="`打开${app.name}（新标签页）`"
      @click="launch"
    >
      打开
      <Icon name="i-lucide-external-link" class="size-3.5" aria-hidden="true" />
    </a>
  </article>
</template>

<style scoped>
.app-discovery-card {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
  border-bottom: 1px solid var(--ui-border-muted);
}

.app-discovery-card__detail {
  display: flex;
  align-items: center;
  gap: 0.875rem;
  min-width: 0;
  flex: 1;
  padding-block: 1rem;
  border-radius: 0.625rem;
}

.app-discovery-card__detail :deep(.app-explorer-icon) {
  width: 3rem;
  height: 3rem;
  border-radius: 0.875rem;
}

.app-discovery-card__external-link {
  display: inline-flex;
  min-height: 2.75rem;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  flex: none;
  border-radius: 0.625rem;
  color: var(--ui-primary);
  font-size: 0.875rem;
  font-weight: 500;
}

.app-discovery-card__detail:hover h3,
.app-discovery-card__external-link:hover {
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

.app-discovery-card a:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
</style>
