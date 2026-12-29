<script setup lang="ts">
import type { AppChangelogEntry, AppChangelogEntryPlatform, AppChangelogPlatform } from '#shared/utils/app-changelog'
import { APP_CHANGELOG_PLATFORM_LABELS } from '#shared/utils/app-changelog'
import AppChangelogNotes from './AppChangelogNotes.vue'

const props = defineProps<{
  entries: AppChangelogEntry[]
  showLatest: boolean
  hasMore?: boolean
  loading?: boolean
  loadError?: boolean
}>()

const emit = defineEmits<{ more: [] }>()
const batch = 6
const limit = shallowRef(batch)
const activePlatform = shallowRef<AppChangelogPlatform>('all')
const platforms = computed(() => {
  const counts = new Map<AppChangelogEntryPlatform, number>()
  for (const entry of props.entries) {
    for (const platform of entry.platforms)
      counts.set(platform, (counts.get(platform) ?? 0) + 1)
  }
  const order: AppChangelogEntryPlatform[] = ['ios', 'macos', 'android', 'windows', 'web', 'general']
  return [
    { id: 'all' as const, count: props.entries.length },
    ...order.filter(id => counts.has(id)).map(id => ({ id, count: counts.get(id) })),
  ]
})

const hasFilters = computed(() => platforms.value.some(item => item.count !== props.entries.length))

watch(platforms, (items) => {
  if (!hasFilters.value || !items.some(item => item.id === activePlatform.value))
    activePlatform.value = 'all'
})

const filtered = computed(() => {
  const platform = activePlatform.value
  return platform === 'all' ? props.entries : props.entries.filter(entry => entry.platforms.includes(platform))
})

const visible = computed(() => filtered.value.slice(0, limit.value))
const hasNext = computed(() => limit.value < filtered.value.length || props.hasMore)
const sentinel = useTemplateRef('sentinel')
const autoLoaded = shallowRef(false)

function revealMore() {
  if (props.loading)
    return
  if (limit.value >= filtered.value.length)
    emit('more')
  limit.value += batch
}

watch(activePlatform, () => {
  limit.value = batch
  autoLoaded.value = false
})

// Only one automatic batch per filter. The footer stays reachable and keyboard
// users can request more even when IntersectionObserver isn't available.
useIntersectionObserver(sentinel, ([entry]) => {
  if (entry?.isIntersecting && !autoLoaded.value && !props.loading && !props.loadError && hasNext.value) {
    autoLoaded.value = true
    revealMore()
  }
}, { rootMargin: '200px' })

function versionTitle(entry: AppChangelogEntry): string {
  if (!entry.tag || entry.title !== entry.tag)
    return entry.title
  return entry.tag.replace(/^(?:studio|merch(?:-macos|-windows)?)-(?=v\d)/, '').replace(/-rc\.(\d+)$/, ' RC $1')
}

const latest = computed(() => props.showLatest && activePlatform.value === 'all'
  ? props.entries.find(entry => !entry.upcoming)?.id
  : null)
const foldable = computed(() => visible.value.filter(entry => entry.bullets.length))
const firstNote = computed(() => foldable.value.find(entry => !entry.installationOnly)?.id)
// Only store explicit choices. Filtering and background refreshes retain the user's decisions by release ID.
const choices = shallowReactive(new Map<string, boolean>())
function isExpanded(entry: AppChangelogEntry): boolean {
  return choices.get(entry.id) ?? (entry.id === firstNote.value)
}

const allExpanded = computed(() => foldable.value.every(isExpanded))
function toggleVisible() {
  const expand = !allExpanded.value
  for (const entry of foldable.value)
    choices.set(entry.id, expand)
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div v-if="hasFilters" class="flex flex-wrap items-center gap-2" role="group" aria-label="按平台筛选更新日志">
        <AppButton
          v-for="platform in platforms"
          :key="platform.id"
          size="sm"
          :color="activePlatform === platform.id ? 'primary' : 'neutral'"
          :variant="activePlatform === platform.id ? 'soft' : 'outline'"
          :aria-pressed="activePlatform === platform.id"
          @click="activePlatform = platform.id"
        >
          {{ APP_CHANGELOG_PLATFORM_LABELS[platform.id] }}
          <span class="ml-1 tabular-nums opacity-70">{{ platform.count }}</span>
        </AppButton>
      </div>
      <span v-else class="text-sm text-muted tabular-nums">{{ hasMore ? '已加载' : '共' }} {{ entries.length }} 条记录</span>
      <div class="ml-auto flex flex-wrap items-center gap-2">
        <slot name="actions" />
        <AppButton
          v-if="foldable.length > 1"
          size="sm"
          variant="ghost"
          color="neutral"
          :icon="allExpanded ? 'i-lucide-chevrons-down-up' : 'i-lucide-chevrons-up-down'"
          :label="allExpanded ? '全部收起' : hasNext ? '展开可见版本' : '全部展开'"
          @click="toggleVisible"
        />
      </div>
    </div>
    <slot name="status" />
    <div>
      <AppChangelogVersion
        v-for="(entry, index) in visible"
        :key="entry.id"
        :class="index < batch ? 'ylf-rise' : 'older-release'"
        :style="index < batch ? { '--i': index + 1 } : undefined"
        :title="versionTitle(entry)"
        :date="entry.date ?? (entry.upcoming ? '待发布' : undefined)"
        :latest="entry.id === latest"
        :collapsible="entry.bullets.length > 0"
        :expanded="isExpanded(entry)"
        :toggle-label="entry.installationOnly ? '安装说明' : undefined"
        @toggle="choices.set(entry.id, !isExpanded(entry))"
      >
        <template #meta>
          <div class="flex flex-wrap items-center gap-2">
            <AppBadge
              v-for="platform in entry.platforms"
              :key="platform"
              color="neutral"
              variant="outline"
              size="xs"
              :label="APP_CHANGELOG_PLATFORM_LABELS[platform]"
            />
            <span
              v-if="entry.tag && !entry.title.includes(entry.tag)"
              class="rounded bg-[var(--ui-bg-muted)] px-1.5 py-0.5 font-mono text-xs text-muted [overflow-wrap:anywhere]"
            >
              {{ entry.tag }}
            </span>
            <a
              :href="entry.url"
              :title="entry.tag ?? entry.title"
              target="_blank"
              rel="noopener noreferrer"
              class="ml-auto inline-flex min-h-7 items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-highlighted"
            >
              在 GitHub 查看
              <span class="sr-only">{{ entry.title }}</span>
              <Icon name="i-lucide-arrow-up-right" class="size-3.5" aria-hidden="true" />
            </a>
          </div>
        </template>
        <template v-if="entry.bullets.length" #body>
          <AppChangelogNotes :entry="entry" />
        </template>
      </AppChangelogVersion>
    </div>
    <div v-if="hasNext" ref="sentinel" class="flex flex-col items-center gap-2">
      <p v-if="loadError" role="status" class="text-sm text-muted">
        暂时无法加载更早的记录，已显示的内容仍可阅读。
      </p>
      <AppButton
        color="neutral"
        variant="outline"
        size="sm"
        :loading="loading"
        :icon="loadError ? 'i-lucide-refresh-cw' : 'i-lucide-chevron-down'"
        :label="loadError ? '重试' : '加载更早版本'"
        @click="revealMore"
      />
    </div>
  </div>
</template>

<style scoped>
/* Skip layout and paint for off-screen cards, remembering each measured height. */
.older-release {
  content-visibility: auto;
  contain-intrinsic-block-size: auto 9rem;
}
</style>
