<script setup lang="ts">
import { MY_APPS_PATH } from '~/utils/appRoutes'

const props = withDefaults(defineProps<{
  section?: keyof typeof sets
  menu?: boolean
  tabs?: boolean
}>(), { section: 'apps' })

defineEmits<{ select: [] }>()

const sets = {
  apps: ['home', 'recent', 'weekly', 'apps', 'workshops', 'reports'],
  profile: ['home', 'recent', 'accounts', 'scan', 'console', 'reports'],
} as const
const entries = {
  home: ['/home', '云居', 'i-lucide-house'],
  recent: ['/recent', '最近使用', 'i-lucide-history'],
  weekly: ['/charts/weekly', '本周热门', 'i-lucide-trophy'],
  apps: [MY_APPS_PATH, '我的应用', 'i-lucide-boxes'],
  workshops: ['/workshops', '个人工坊', 'i-lucide-store'],
  reports: ['/reports', '我的举报', 'i-lucide-flag'],
  accounts: ['/accounts', '切换账号', 'i-lucide-users'],
  scan: ['/scan', '扫一扫', 'i-lucide-scan-line'],
  console: ['/developer/console', '网页诊断', 'i-lucide-activity'],
} as const
const route = useRoute()
const links = computed(() => sets[props.section].map(key => entries[key]))
function current(path: string) {
  if (route.path === path)
    return 'page'
  if (route.path.startsWith(`${path}/`) || (path === MY_APPS_PATH && /^\/u\/[^/]+\/apps\/[^/]+\/edit(?:\/|$)/.test(route.path)))
    return 'location'
}
</script>

<template>
  <nav aria-label="应用服务" class="market-nav" :class="{ 'market-nav--menu': menu, 'market-nav--tabs': tabs }">
    <NuxtLink v-for="[path, label, icon] in links" :key="path" :to="path" :aria-current="current(path)" :class="{ 'is-selected': current(path) }" @click="$emit('select')">
      <Icon v-if="!tabs" :name="icon" aria-hidden="true" class="size-4 shrink-0" />
      {{ label }}
    </NuxtLink>
  </nav>
</template>

<style scoped>
.market-nav {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 4px;
  padding: 5px;
  border: 1px solid var(--ui-border);
  background: color-mix(in srgb, var(--ui-primary) 4%, var(--ui-bg));
  border-radius: 1.15rem;
  container-type: inline-size;
}
.market-nav a {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  min-height: 44px;
  border-radius: 0.85rem;
  color: var(--ui-text-muted);
  font-size: 0.875rem;
  font-weight: 550;
}
.market-nav a:hover {
  background: var(--ui-bg);
  color: var(--ui-text-highlighted);
}
.market-nav a:focus-visible {
  outline: 2px solid var(--ui-primary);
}
.market-nav a.is-selected {
  background: var(--ui-bg);
  color: var(--ui-primary);
  font-weight: 650;
  box-shadow:
    0 1px 4px #1937611c,
    inset 0 0 0 1px color-mix(in srgb, var(--ui-primary) 25%, transparent);
}
@media (max-width: 740px) {
  .market-nav {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@container (max-width: 290px) {
  .market-nav a {
    flex-direction: column;
    gap: 2px;
    font-size: 0.8rem;
    min-height: 54px;
  }
}

.market-nav--menu {
  grid-template-columns: 1fr;
  width: 9rem;
  gap: 0;
  padding: 0;
  background: transparent;
  border: 0;
  container-type: normal;
}

.market-nav--menu a {
  justify-content: flex-start;
  gap: 0.75rem;
  padding: 0 0.75rem;
  border-radius: 0.625rem;
  color: var(--ui-text);
  font-weight: 500;
}

.market-nav--menu a:hover {
  background: var(--ylf-c-bg-soft);
}

.market-nav--tabs {
  display: flex;
  white-space: nowrap;
  gap: clamp(1rem, 2.75vw, 2.5rem);
  padding: 0;
  overflow-x: auto;
  scrollbar-width: none;
  container-type: normal;
  border: 0;
  box-shadow: inset 0 -1px var(--ui-border);
  border-radius: 0;
  background: transparent;
}

.market-nav--tabs a {
  flex: none;
  min-height: 3rem;
  padding-inline: 0.5rem;
  border-radius: 0;
  font-size: 0.9375rem;
  font-weight: 500;
  color: var(--ui-text-muted);
  outline-offset: -2px;
}

.market-nav--tabs a:hover,
.market-nav--tabs a.is-selected {
  background: transparent;
  color: var(--ui-text-highlighted);
}

.market-nav--tabs a.is-selected {
  font-weight: 600;
  box-shadow: inset 0 -2px currentColor;
}

@media (max-width: 42rem) {
  .market-nav--tabs {
    gap: 0;
    margin-inline: -0.5rem;
  }

  .market-nav--tabs a {
    flex: 1 0 auto;
    min-width: 2.75rem;
    min-height: 2.75rem;
    padding: 0;
    font-size: clamp(0.75rem, 3.35vw, 0.875rem);
  }
}
</style>
