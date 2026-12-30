<script setup lang="ts">
import type { AppRecord } from '~/types/app'
import MarketPanel from '~/components/apps/MarketPanel.vue'
import { resolveAppIconSrc } from '~/config/app-icons'
import { getMyAppEditPath, MY_APPS_NEW_PATH } from '~/utils/appRoutes'

definePageMeta({ layout: 'default' })
useSeoMeta({ title: '我的应用', description: '管理您发布的应用', robots: 'noindex' })

const { loading: authLoading } = useTcbAuth()
const { getMyApps } = useApps()

// 登录守卫：会话就绪后仍未登录才跳登录，并保留完整回跳地址。
useRequireAuth()

const failed = ref(false)
const apps = ref<AppRecord[]>([])
const loading = ref(true)

onUserSession(load)
async function load() {
  loading.value = true
  failed.value = false
  try {
    apps.value = await getMyApps()
  }
  catch (err) {
    failed.value = true
    console.error('加载应用列表失败:', err)
  }
  finally {
    loading.value = false
  }
}

function formatDate(ts: number) {
  return new Date(ts).toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

const audiences = {
  owner: { label: '仅自己', icon: 'i-lucide-lock' },
  workshop: { label: '工坊成员', icon: 'i-lucide-users' },
  public: { label: '主页公开', icon: 'i-lucide-globe-2' },
} as const

const rows = computed(() => apps.value.map(item => ({
  item,
  icon: resolveAppIconSrc(item),
  audience: audiences[item.audience || (item.isPublic ? 'public' : 'owner')],
})))
const ready = computed(() => !authLoading.value && !loading.value && !failed.value)
</script>

<template>
  <MarketPanel title="我的应用">
    <template #count>
      <span v-if="ready" class="text-muted tabular-nums sm:text-lg">{{ apps.length }}</span>
    </template>
    <template #actions>
      <AppButton v-if="ready && apps.length" :to="MY_APPS_NEW_PATH" label="创建应用" icon="i-lucide-plus" />
    </template>

    <div v-if="authLoading || loading" class="min-w-0 space-y-5" aria-busy="true" aria-label="正在加载我的应用">
      <div v-for="n in 3" :key="n" class="flex items-center gap-4">
        <div class="ylf-shimmer size-11 shrink-0 rounded-xl" />
        <div class="flex-1 space-y-2">
          <div class="ylf-shimmer h-4 w-36 rounded-full" />
          <div class="ylf-shimmer h-3 w-3/5 rounded-full" />
        </div>
      </div>
    </div>
    <div v-else-if="failed" role="alert" class="min-w-0 actions justify-between">
      应用加载失败
      <AppButton variant="soft" label="重新加载" icon="i-lucide-refresh-cw" @click="load" />
    </div>
    <div v-else-if="!apps.length" class="py-10 text-center">
      <Icon name="i-lucide-package" aria-hidden="true" class="mt-4 mb-2 size-8 text-primary" />
      <h2>还没有应用</h2>
      <p class="mt-2 mb-5 text-sm text-muted">
        创建应用后，可以选择仅自己使用、分享给工坊或公开展示。
      </p>
      <AppButton class="mb-4" :to="MY_APPS_NEW_PATH" label="创建应用" icon="i-lucide-plus" />
    </div>

    <ul v-else class="min-w-0 divide-y divide-default border-b border-default p-0!">
      <li v-for="{ item, icon, audience } in rows" :key="item._id">
        <NuxtLink
          :to="getMyAppEditPath(item.slug)"
          class="my-app-row group rounded-xl hover:bg-primary/[0.04] focus-visible:outline-offset-[-3px] motion-safe:transition-colors"
        >
          <span
            class="my-app-icon grid size-11 place-items-center overflow-hidden rounded-xl text-2xl max-md:self-start md:size-14 md:rounded-2xl md:text-3xl"
            :style="{ '--app-color': item.themeColor || 'var(--ui-primary)' }"
          >
            <img v-if="icon" :src="icon" alt="" loading="lazy" class="size-full object-cover">
            <span v-else-if="item.emoji" aria-hidden="true">{{ item.emoji }}</span>
            <Icon v-else name="i-lucide-box" aria-hidden="true" class="size-5 text-muted" />
          </span>
          <div class="min-w-0">
            <span class="block truncate font-semibold text-highlighted group-hover:text-primary md:text-lg">{{ item.name }}</span>
            <p v-if="item.description" class="mt-1 truncate text-sm text-muted">
              {{ item.description }}
            </p>
          </div>
          <div class="flex min-w-0 items-center gap-2 text-xs max-md:col-start-2 md:flex-col md:items-start md:gap-1 md:text-base">
            <span class="min-w-0 max-w-full truncate">{{ item.slug }}</span>
            <span v-if="item.githubRepo" class="flex min-w-0 max-w-full items-center gap-1.5 text-muted md:text-sm">
              <Icon name="i-ri-github-fill" class="size-4 shrink-0" aria-hidden="true" />
              <span class="truncate">{{ item.githubRepo }}</span>
            </span>
          </div>
          <div class="flex items-center justify-between gap-1 text-xs text-muted max-md:col-start-2 md:contents md:text-sm lg:text-base">
            <span class="flex items-center gap-1 md:gap-2.5">
              <Icon :name="audience.icon" class="size-3.5 md:size-[1.125rem]" aria-hidden="true" />
              {{ audience.label }}
            </span>
            <span class="text-end tabular-nums md:min-w-[11.25em]"><span class="max-sm:sr-only">更新于 </span>{{ formatDate(item.updatedAt) }}</span>
          </div>
          <Icon
            name="i-lucide-chevron-right" aria-hidden="true"
            class="size-4 max-md:col-start-3 max-md:row-start-1 text-muted group-hover:text-primary motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5"
          />
        </NuxtLink>
      </li>
    </ul>
  </MarketPanel>
</template>

<style scoped>
.my-app-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.375rem 0.75rem;
  padding-block: 1rem;
}

.my-app-icon {
  background: color-mix(in srgb, var(--app-color) 14%, var(--ylf-surface));
}

@media (min-width: 48rem) {
  .my-app-row {
    grid-template-columns: auto minmax(0, 1.6fr) minmax(0, 1fr) minmax(6rem, 0.75fr) auto auto;
    gap: clamp(0.75rem, 1.75vw, 1.5rem);
    padding: 1.25rem 0.5rem;
  }
}
</style>
