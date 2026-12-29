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

function audienceLabel(item: AppRecord) {
  if (item.audience === 'workshop')
    return '坊客专属'
  if (item.audience === 'owner' || (!item.audience && !item.isPublic))
    return '仅自己'
  return '主页公开'
}

function appManagementHref(item: AppRecord) {
  return getMyAppEditPath(item.slug)
}
</script>

<template>
  <MarketPanel title="我的应用" description="管理应用资料、访问范围与市场投稿。">
    <!-- 骨架屏 -->
    <div v-if="authLoading || loading" class="mx-auto max-w-4xl space-y-5" aria-busy="true" aria-label="正在加载我的应用">
      <div class="ylf-shimmer h-24 rounded-[var(--ylf-radius-xl)]" />
      <div class="space-y-3">
        <div v-for="n in 3" :key="n" class="ylf-card flex items-center gap-4 rounded-[var(--ylf-radius-lg)] p-4 sm:p-5">
          <div class="ylf-shimmer size-11 shrink-0 rounded-[22%]" />
          <div class="flex-1 space-y-2">
            <div class="ylf-shimmer h-4 w-36 rounded-full" />
            <div class="ylf-shimmer h-3 w-3/5 rounded-full" />
          </div>
        </div>
      </div>
    </div>

    <div v-else class="mx-auto max-w-4xl space-y-5">
      <div v-if="apps.length" class="actions justify-between">
        <h2>我的应用 <AppBadge color="neutral" :label="String(apps.length)" /></h2>
        <AppButton :to="MY_APPS_NEW_PATH" label="创建应用" icon="i-lucide-plus" />
      </div>
      <div v-if="failed" role="alert" class="ylf-card panel actions justify-between">
        应用加载失败
        <AppButton variant="soft" label="重新加载" icon="i-lucide-refresh-cw" @click="load" />
      </div>
      <div v-else-if="apps.length === 0" class="ylf-empty-state ylf-rise rounded-[var(--ylf-radius-lg)] px-4 py-16 text-center" style="--i: 1">
        <span class="ylf-empty-cloud ylf-bob size-14!" aria-hidden="true">
          <Icon name="i-lucide-package" class="size-7" />
        </span>

        <p class="mb-2 text-lg font-medium text-highlighted">
          还没有发布任何应用
        </p>
        <p class="mb-6 text-sm text-muted">
          创建应用后，可以选择仅自己使用、分享给工坊或公开展示。
        </p>
        <AppButton
          :to="MY_APPS_NEW_PATH"
          label="创建应用"
          icon="i-lucide-plus"
          color="primary"
        />
      </div>

      <!-- 应用列表 -->
      <div v-else class="space-y-3">
        <NuxtLink
          v-for="(item, index) in apps"
          :key="item._id"
          :to="appManagementHref(item)"
          class="ylf-card ylf-rise my-app-row group flex items-start gap-4 rounded-[var(--ylf-radius-lg)] p-4 sm:p-5"
          :style="{ '--i': 1 + Math.min(index, 8) * 0.5 }"
        >
          <div class="ylf-icon-tile flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[22%]">
            <img
              v-if="resolveAppIconSrc(item)"
              :src="resolveAppIconSrc(item)"
              :alt="item.name"
              class="size-full object-cover"
            >
            <span v-else-if="item.emoji" class="text-2xl leading-none">{{ item.emoji }}</span>
            <Icon v-else name="i-lucide-box" class="size-5 text-muted" />
          </div>

          <div class="min-w-0 flex-1">
            <div class="mb-1 flex flex-wrap items-center gap-2">
              <span class="truncate font-semibold text-highlighted transition-colors group-hover:text-primary">
                {{ item.name }}
              </span>
              <AppBadge
                :label="audienceLabel(item)"
                :icon="item.audience === 'workshop' ? 'i-lucide-store' : item.audience === 'owner' || (!item.audience && !item.isPublic) ? 'i-lucide-lock' : 'i-lucide-globe-2'"
                :color="item.audience === 'public' || (!item.audience && item.isPublic) ? 'success' : 'neutral'"
                variant="subtle"
                size="xs"
              />
            </div>
            <p v-if="item.description" class="mb-2 truncate text-sm text-muted">
              {{ item.description }}
            </p>
            <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-dimmed">
              <span class="font-mono">{{ item.slug }}</span>
              <span v-if="item.githubRepo" class="flex items-center gap-1">
                <Icon name="i-ri-github-fill" class="size-3.5" aria-hidden="true" />
                {{ item.githubRepo }}
              </span>
              <span class="tabular-nums">更新于 {{ formatDate(item.updatedAt) }}</span>
            </div>
          </div>

          <Icon
            name="i-lucide-chevron-right"
            class="my-app-row__chevron mt-1 size-5 shrink-0 text-dimmed group-hover:text-primary"
            aria-hidden="true"
          />
        </NuxtLink>
      </div>
    </div>
  </MarketPanel>
</template>

<style scoped>
.my-app-row {
  transition:
    border-color var(--ylf-duration-fast) var(--ylf-ease-standard),
    box-shadow var(--ylf-duration-fast) var(--ylf-ease-standard),
    translate var(--ylf-duration-slow) var(--ylf-ease-spring);
}

.my-app-row__chevron {
  transition:
    color var(--ylf-duration-fast) var(--ylf-ease-standard),
    translate var(--ylf-duration-slow) var(--ylf-ease-spring);
}

@media (hover: hover) and (pointer: fine) {
  .my-app-row:hover {
    border-color: var(--ylf-ring);
    box-shadow: var(--ylf-paper-card-shadow-hover);
    translate: 0 -2px;
  }

  .my-app-row:hover .my-app-row__chevron {
    translate: 3px 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .my-app-row,
  .my-app-row__chevron {
    transition: none;
  }

  .my-app-row:hover,
  .my-app-row:hover .my-app-row__chevron {
    translate: none;
  }
}
</style>
