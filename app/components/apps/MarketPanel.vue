<script setup lang="ts">
import { Boxes, Flag, History, House, Store, TrendingUp } from '@lucide/vue'

defineProps<{ title: string, description: string, busy?: boolean, error?: string, notice?: string }>()
const links = [
  ['/home', '云居', House],
  ['/recent', '最近使用', History],
  ['/charts/weekly', '本周热门', TrendingUp],
  ['/apps', '我的应用', Boxes],
  ['/workshops', '个人工坊', Store],
  ['/reports', '我的举报', Flag],
] as const
</script>

<template>
  <AppContainer class="py-6 sm:py-10">
    <div class="market mx-auto max-w-4xl space-y-5">
      <SubpageHero :title="title" :description="description" />
      <nav aria-label="应用服务" class="flex flex-wrap gap-2">
        <NuxtLink v-for="[path, label, icon] in links" :key="path" :to="path" class="inline-flex items-center gap-1.5 rounded-full border border-default px-3 py-2 text-sm hover:bg-elevated" exact-active-class="bg-elevated text-primary">
          <component :is="icon" class="size-4" />{{ label }}
        </NuxtLink>
      </nav>
      <p v-if="error" role="alert" class="rounded-xl bg-red-500/10 p-4 text-sm text-red-600 dark:text-red-300">
        {{ error }}
      </p>
      <p v-if="notice" role="status" class="rounded-xl bg-primary/10 p-4 text-primary">
        {{ notice }}
      </p>
      <div :aria-busy="busy" class="space-y-5">
        <slot />
      </div>
    </div>
  </AppContainer>
</template>

<style>
.market .panel {
  padding: clamp(1rem, 3vw, 1.65rem);
  border-radius: var(--ylf-radius-lg);
}
.market h2 {
  font-size: 1.125rem;
  font-weight: 650;
}
.market label {
  display: grid;
  min-width: 0;
  gap: 0.4rem;
  font-size: 0.875rem;
  font-weight: 500;
}
.market :is(input, select, textarea) {
  width: 100%;
  min-width: 0;
  border: 1px solid var(--ui-border);
  background: var(--ui-bg);
  border-radius: 0.8rem;
  padding: 0.65rem 0.85rem;
  font-size: 1rem;
  font-weight: 400;
}
.market :is(input, select, textarea):focus {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.market :is(button, input, select):disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.market .actions {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  flex-wrap: wrap;
}
.market .action {
  border: 1px solid var(--ui-border);
  padding: 0.55rem 1rem;
  border-radius: 999px;
  font-size: 0.9rem;
  font-weight: 550;
  cursor: pointer;
}
.market .action:hover {
  background: var(--ui-bg-elevated);
}
.market .action.primary {
  background: var(--ui-primary);
  color: var(--ui-bg);
}
</style>
