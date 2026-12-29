<script setup lang="ts">
import type { AppChangelogEntry } from '#shared/utils/app-changelog'
import { CHANGELOG_CATEGORIES } from '#shared/utils/app-changelog'

const props = defineProps<{ entry: AppChangelogEntry }>()
const icons = {
  feature: 'i-lucide-sparkles',
  improvement: 'i-lucide-zap',
  fix: 'i-lucide-bug',
}
const batch = 8
const limit = shallowRef(batch)
const sections = computed(() => {
  const { bullets, groups } = props.entry
  if (!groups?.length)
    return [{ start: 0, category: null, items: bullets.slice(0, limit.value) }]

  return groups.filter(group => group.start < limit.value).map(({ start, category }, index) => ({
    start,
    category,
    items: bullets.slice(start, Math.min(groups[index + 1]?.start ?? bullets.length, limit.value)),
  }))
})
</script>

<template>
  <div class="version-notes space-y-4 border-t border-default pt-3 text-sm leading-6 text-foreground [overflow-wrap:anywhere]">
    <div v-for="section in sections" :key="section.start" :data-category="section.category">
      <h3 v-if="section.category" class="flex items-center gap-1.5">
        <Icon :name="icons[section.category]" class="size-4" aria-hidden="true" />
        {{ CHANGELOG_CATEGORIES[section.category] }}
      </h3>
      <ul>
        <li v-for="bullet in section.items" :key="bullet">
          {{ bullet }}
        </li>
      </ul>
    </div>
    <AppButton
      v-if="entry.bullets.length > limit"
      variant="link"
      size="sm"
      color="primary"
      icon="i-lucide-chevron-down"
      :label="`继续阅读（剩余 ${entry.bullets.length - limit} 条）`"
      @click="limit += batch"
    />
  </div>
</template>

<style scoped>
.version-notes [data-category='feature'] {
  --category: var(--ui-success);
}

.version-notes [data-category='improvement'] {
  --category: var(--ui-primary);
}

.version-notes [data-category='fix'] {
  --category: var(--ui-warning);
}

.version-notes h3 {
  margin: 0 0 0.375rem;
  font-size: 0.9375rem;
  line-height: 1.5;
}

.version-notes h3 > :first-child,
.version-notes li::marker {
  color: var(--category, var(--ui-primary));
}

.version-notes ul {
  margin: 0;
  padding-inline-start: 1.25rem;
}

.version-notes li {
  margin: 0;
}

.version-notes li + li {
  margin-block-start: 0.375rem;
}
</style>
