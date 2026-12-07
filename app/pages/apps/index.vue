<script setup lang="ts">
import type { AppRecord } from '~/types/app'
import { isOfficialUser } from '~/config'
import { resolveAppIconSrc } from '~/config/app-icons'

definePageMeta({ layout: 'default' })
useSeoMeta({ title: '我的应用', description: '管理您发布的应用' })

const { user, loading: authLoading } = useTcbAuth()
const { getMyApps } = useApps()

// 登录守卫：会话就绪后仍未登录才跳登录（双层会话 cookie 恢复窗口内不误跳）
useRequireAuth('/apps')

// 开发者平台未上线，仅官方账号可自助发布应用
const canCreate = computed(() => isOfficialUser(user.value))

const apps = ref<AppRecord[]>([])
const loading = ref(true)

// 会话就绪后再拉「我的应用」（公开路由不经中间件恢复登录态，需自行等待）
onUserSession(async () => {
  try {
    apps.value = await getMyApps()
  }
  catch (err) {
    console.error('加载应用列表失败:', err)
  }
  finally {
    loading.value = false
  }
})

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
  if (item.audience === 'owner')
    return '仅自己'
  return '主页公开'
}

function appManagementHref(item: AppRecord) {
  return `https://apps.yunle.fun/workshop/${encodeURIComponent(item.slug)}`
}
</script>

<template>
  <AppContainer class="py-8 sm:py-10">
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
      <SubpageHero title="我的应用" description="管理发布到云乐坊的应用入口与链接">
        <template v-if="canCreate" #trailing>
          <AppButton
            to="https://apps.yunle.fun/workshop/new"
            label="创建应用"
            icon="i-lucide-plus"
            size="lg"
            class="ylf-glass-btn rounded-full"
          />
        </template>
      </SubpageHero>

      <!-- 空状态 -->
      <div v-if="apps.length === 0" class="ylf-empty-state ylf-rise rounded-[var(--ylf-radius-lg)] px-4 py-16 text-center" style="--i: 1">
        <span class="ylf-empty-cloud ylf-bob size-14!" aria-hidden="true">
          <Icon name="i-lucide-package" class="size-7" />
        </span>
        <template v-if="canCreate">
          <p class="mb-2 text-lg font-medium text-highlighted">
            还没有发布任何应用
          </p>
          <p class="mb-6 text-sm text-muted">
            创建你的第一个应用，像管理 GitHub 仓库一样管理它们
          </p>
          <AppButton
            to="https://apps.yunle.fun/workshop/new"
            label="创建第一个应用"
            icon="i-lucide-plus"
            color="primary"
            variant="soft"
          />
        </template>
        <template v-else>
          <p class="mb-2 text-lg font-medium text-highlighted">
            开发者发布功能即将开放
          </p>
          <p class="text-sm text-muted">
            目前仅上架官方开发的应用，自助发布敬请期待
          </p>
        </template>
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
  </AppContainer>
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
