<script setup lang="ts">
import type { AppChangelogEntry, AppChangelogEntryPlatform, AppChangelogPlatform } from '#shared/utils/app-changelog'
import { APP_CHANGELOG_PLATFORM_LABELS } from '#shared/utils/app-changelog'

const props = defineProps<{
  entries: AppChangelogEntry[]
  showLatest: boolean
}>()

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

const visible = computed(() => {
  const platform = activePlatform.value
  return platform === 'all' ? props.entries : props.entries.filter(entry => entry.platforms.includes(platform))
})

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
      <span v-else class="text-sm text-muted tabular-nums">共 {{ entries.length }} 条记录</span>
      <div class="ml-auto flex flex-wrap items-center gap-2">
        <slot name="actions" />
        <AppButton
          v-if="foldable.length > 1"
          size="sm"
          variant="ghost"
          color="neutral"
          :icon="allExpanded ? 'i-lucide-chevrons-down-up' : 'i-lucide-chevrons-up-down'"
          :label="allExpanded ? '全部收起' : '全部展开'"
          @click="toggleVisible"
        />
      </div>
    </div>
    <slot name="status" />
    <div>
      <AppChangelogVersion
        v-for="(entry, index) in visible"
        :key="entry.id"
        class="ylf-rise"
        :style="{ '--i': Math.min(index + 1, 8) }"
        :title="entry.title"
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
          <ul class="list-disc space-y-1.5 border-t border-default pt-3 pl-5 text-sm leading-6 text-foreground [overflow-wrap:anywhere]">
            <li v-for="bullet in entry.bullets" :key="bullet">
              {{ bullet }}
            </li>
          </ul>
        </template>
      </AppChangelogVersion>
    </div>
  </div>
</template>
