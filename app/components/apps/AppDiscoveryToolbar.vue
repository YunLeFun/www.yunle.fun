<script setup lang="ts">
import type { ExplorerCategory, ExplorerCategoryFilter } from '~/types/app-explorer'
import { computed, useId, useTemplateRef } from 'vue'

const props = defineProps<{
  query: string
  selectedCategory: ExplorerCategoryFilter
  categories: ExplorerCategory[]
  resultCount: number
}>()

const emit = defineEmits<{
  'update:query': [value: string]
  'update:category': [value: ExplorerCategoryFilter]
}>()

const searchId = `app-search-${useId()}`
const filters = useTemplateRef('filters')
const { arrivedState, measure } = useScroll(filters)
useResizeObserver(filters, measure)
watch(() => props.categories, measure, { flush: 'post' })
watch(() => props.selectedCategory, () => {
  const row = filters.value
  if (row && row.scrollWidth > row.clientWidth)
    row.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
}, { flush: 'post' })

const choices = computed(() => [{ id: 'all' as const, label: '全部' }, ...props.categories])
const hasActiveFilter = computed(() => Boolean(props.query) || props.selectedCategory !== 'all')
const announcedStatus = ref('')
let announceTimer: ReturnType<typeof setTimeout> | undefined

function updateAnnouncement() {
  announcedStatus.value = hasActiveFilter.value ? `找到 ${props.resultCount} 个应用` : ''
}

watch(
  [() => props.query, () => props.selectedCategory, () => props.resultCount],
  ([newQuery, newCategory], oldValues) => {
    const oldQuery = oldValues?.[0]
    const oldCategory = oldValues?.[1]
    if (!hasActiveFilter.value) {
      clearTimeout(announceTimer)
      announceTimer = undefined
      announcedStatus.value = ''
      return
    }
    if (oldQuery !== undefined && newQuery !== oldQuery) {
      clearTimeout(announceTimer)
      announceTimer = setTimeout(() => {
        announceTimer = undefined
        updateAnnouncement()
      }, 350)
      return
    }
    if (oldCategory !== undefined && newCategory !== oldCategory) {
      clearTimeout(announceTimer)
      announceTimer = undefined
      updateAnnouncement()
      return
    }
    if (!announceTimer)
      updateAnnouncement()
  },
  { immediate: true },
)

onBeforeUnmount(() => clearTimeout(announceTimer))

function updateQuery(value: string | number | null | undefined) {
  emit('update:query', String(value ?? ''))
}

function clearFilters() {
  emit('update:query', '')
  emit('update:category', 'all')
}
</script>

<template>
  <section class="app-discovery-toolbar" aria-label="筛选应用">
    <div class="app-discovery-toolbar__search">
      <label :for="searchId" class="sr-only">搜索应用</label>
      <AppInput
        :id="searchId"
        :model-value="query"
        type="search"
        icon="i-lucide-search"
        size="xl"
        placeholder="搜索应用或用途"
        class="h-11 w-full rounded-[12px] bg-[var(--ylf-c-surface-raised)]"
        @update:model-value="updateQuery"
      />
    </div>

    <div
      ref="filters"
      class="app-discovery-toolbar__filters"
      :class="{ 'has-more': !arrivedState.right, 'has-previous': !arrivedState.left }"
      role="group"
      aria-label="应用分类"
    >
      <button
        v-for="category in choices"
        :key="category.id"
        type="button"
        :data-category="category.id"
        :aria-pressed="selectedCategory === category.id"
        class="app-discovery-toolbar__category"
        @click="emit('update:category', category.id)"
      >
        {{ category.label }}
      </button>
    </div>

    <AppStatusRegion
      politeness="polite"
      atomic
      class="sr-only"
      :message="announcedStatus"
    />

    <div v-if="hasActiveFilter" class="app-discovery-toolbar__status">
      <span aria-hidden="true">找到 {{ resultCount }} 个应用</span>
      <AppButton
        label="清除筛选"
        icon="i-lucide-x"
        color="neutral"
        variant="ghost"
        size="sm"
        @click="clearFilters"
      />
    </div>
  </section>
</template>

<style scoped>
.app-discovery-toolbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.625rem;
  border-bottom: 1px solid var(--ui-border-muted);
}

.app-discovery-toolbar__filters {
  --start: 0px;
  --end: 0px;
  display: flex;
  gap: clamp(0.875rem, 2vw, 1.5rem);
  overflow-x: auto;
  scrollbar-width: none;
  scroll-padding-inline: 1rem;
  mask-image: linear-gradient(to right, transparent, black var(--start), black calc(100% - var(--end)), transparent);
}

.app-discovery-toolbar__filters.has-more {
  --end: 1.25rem;
}

.app-discovery-toolbar__filters.has-previous {
  --start: 1.25rem;
}

.app-discovery-toolbar__category {
  flex: none;
  min-width: 2.75rem;
  min-height: 2.75rem;
  padding: 0 0.125rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--ui-text-muted);
  cursor: pointer;
  white-space: nowrap;
}

.app-discovery-toolbar__category:hover,
.app-discovery-toolbar__category[aria-pressed='true'] {
  color: var(--ui-primary);
}

.app-discovery-toolbar__category[aria-pressed='true'] {
  font-weight: 600;
  box-shadow: inset 0 -2px currentColor;
}

.app-discovery-toolbar__category:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: -2px;
}

.app-discovery-toolbar__status {
  display: flex;
  min-height: 2rem;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  color: var(--ui-text-muted);
  font-size: 0.875rem;
}

@media (min-width: 768px) {
  .app-discovery-toolbar {
    position: sticky;
    z-index: 10;
    top: 4rem;
    padding-block: 0.5rem 0;
    background-color: var(--ui-bg);
  }

  .app-discovery-toolbar__status {
    grid-column: 1 / -1;
    padding-bottom: 0.5rem;
  }
}

@media (min-width: 1024px) {
  .app-discovery-toolbar {
    grid-template-columns: minmax(16rem, 1fr) auto;
    align-items: center;
    column-gap: 2rem;
    padding-block: 0.75rem;
  }

  .app-discovery-toolbar__status {
    padding-bottom: 0;
  }
}
</style>
