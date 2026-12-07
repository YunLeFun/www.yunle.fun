<script setup lang="ts">
import type { ShowcaseTabItem } from '~/components/apps/AppShowcaseTabs.vue'
import type { AppLandingConfig } from '~/config/app-landings'
import type { AppDetailMeta } from '~/utils/app-detail'
import AppShowcaseTabs from '~/components/apps/AppShowcaseTabs.vue'

defineProps<{
  landing: AppLandingConfig
  meta: AppDetailMeta
  appName: string
}>()

const lifeTabs: ShowcaseTabItem[] = [
  {
    id: 'ios',
    label: 'iOS 纪念章与成就',
    icon: 'i-ri-apple-fill',
    badge: 'SwiftUI + SwiftData · TestFlight',
    headline: '把值得记住的生活瞬间，铸成专属纪念章',
    summary: '原生 Swift 6 / SwiftUI 打造，支持微成就纪念章收藏、愿望分类、期许时间与自定义图片徽章。',
    bullets: [
      '现已开放公开 TestFlight 内测（App Store 审核准备中）',
      '内置本地 SwiftData 持久化与 CloudKit 私有数据库同步',
      '支持从旧版 Ionic / Capacitor 导出 JSON 一键迁入原生客户端',
    ],
    accent: 'monochrome',
  },
  {
    id: 'android',
    label: 'Android 离线指南',
    icon: 'i-ri-android-fill',
    badge: 'Kotlin + Compose + Material 3',
    headline: '离线浏览人生指南，记录本机「我的想做」',
    summary: 'Android 端率先打通离线人生指南浏览与「加入想做」清单管理，数据稳妥保留在设备本地。',
    bullets: [
      '打包同步自 packages/content 的结构化人生指南条目',
      '浏览灵感条目时一键加入「我的想做」，按稳定 ID 本地存储',
      '原生 Jetpack Compose + Material 3 流畅体验',
    ],
    accent: 'android',
  },
  {
    id: 'archive',
    label: '隐私与 ZIP 存档',
    icon: 'i-lucide-archive',
    badge: 'iCloud 私有同步 · ZIP 完整导出',
    headline: '记忆属于你自己，随时完整导出与恢复',
    summary: '不强制云端托管个人生活照片与成就记录，iCloud 私有同步之外提供标准 ZIP 备份归档。',
    bullets: [
      '一份 ZIP 包含全部成就、想做清单与高清纪念照片',
      '恢复时按记录版本智能合并补入，不覆盖较新改动',
      '人生指南内容库以 YAML 开源，欢迎社区共建条目',
    ],
  },
]

// ── Tab 1: Interactive milestone badge collector ──
interface MilestoneBadge {
  id: string
  title: string
  dateLabel: string
  collected: boolean
}

const demoBadges = ref<MilestoneBadge[]>([
  { id: 'sunrise', title: '第一次独行看日出', dateLabel: '已收藏', collected: true },
  { id: 'dinner', title: '亲手做一顿大餐', dateLabel: '点击点亮', collected: false },
  { id: 'run-5k', title: '完成首个 5 公里', dateLabel: '点击点亮', collected: false },
])

const collectedCount = computed(() => demoBadges.value.filter(item => item.collected).length)

function toggleBadge(id: string) {
  const target = demoBadges.value.find(item => item.id === id)
  if (!target)
    return
  target.collected = !target.collected
  target.dateLabel = target.collected ? '已收藏' : '点击点亮'
}

// ── Tab 2: Interactive guide-to-wishlist demo ──
interface GuideWishItem {
  id: string
  title: string
  added: boolean
}

const demoWishes = ref<GuideWishItem[]>([
  { id: 'stargaze', title: '在无光害的夜空下看一次银河', added: true },
  { id: 'ceramic', title: '亲手拉坯烧制一只马克杯', added: false },
])

function toggleWish(id: string) {
  const target = demoWishes.value.find(item => item.id === id)
  if (target)
    target.added = !target.added
}
</script>

<template>
  <AppShowcaseTabs
    section-id="life-showcase"
    title="收藏你的闪光时刻"
    :subtitle="landing.eyebrowTag || `${appName} 原生体验`"
    tablist-label="切换云生功能预览"
    :tabs="lifeTabs"
  >
    <template #stage="{ tab }">
      <!-- Tab 1: 互动点亮人生纪念章 -->
      <div
        v-if="tab.id === 'ios'"
        class="rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3.5 shadow-xs"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="flex items-center gap-1.5 text-xs font-semibold text-highlighted">
            <Icon name="i-lucide-sparkles" class="size-3.5 text-amber-500" aria-hidden="true" />
            人生纪念章
          </span>
          <span class="font-mono text-[11px] text-dimmed tabular-nums">
            已收藏 {{ collectedCount }} / {{ demoBadges.length }} 枚纪念章
          </span>
        </div>

        <ul class="mt-3 space-y-1.5">
          <li v-for="badge in demoBadges" :key="badge.id">
            <button
              type="button"
              data-testid="life-badge-btn"
              :aria-pressed="badge.collected"
              class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--ylf-radius-xs)] px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--ylf-surface-hover)]"
              @click="toggleBadge(badge.id)"
            >
              <span class="flex min-w-0 items-center gap-2">
                <span
                  class="flex size-4.5 shrink-0 items-center justify-center rounded-full transition-colors"
                  :class="badge.collected
                    ? 'life-badge-active text-white'
                    : 'border border-[var(--ui-border)] text-dimmed'"
                  aria-hidden="true"
                >
                  <Icon name="i-lucide-star" class="size-2.5" />
                </span>
                <span
                  class="truncate"
                  :class="badge.collected ? 'font-medium text-highlighted' : 'text-muted'"
                >
                  {{ badge.title }}
                </span>
              </span>
              <span class="shrink-0 font-mono text-[10px] text-dimmed">
                {{ badge.dateLabel }}
              </span>
            </button>
          </li>
        </ul>
      </div>

      <!-- Tab 2: Android 人生指南加入想做 -->
      <div
        v-else-if="tab.id === 'android'"
        class="rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3.5 shadow-xs"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold text-highlighted">人生指南 · 想做清单</span>
          <span class="life-android-tag rounded px-1.5 py-0.5 font-mono text-[10px]">
            离线指南
          </span>
        </div>

        <ul class="mt-2.5 space-y-2">
          <li
            v-for="wish in demoWishes"
            :key="wish.id"
            class="flex items-center justify-between gap-2 rounded-[var(--ylf-radius-xs)] bg-[var(--ui-bg-muted)]/60 px-2.5 py-1.5 text-xs"
          >
            <span class="truncate text-highlighted">{{ wish.title }}</span>
            <button
              type="button"
              data-testid="life-wishlist-btn"
              :aria-pressed="wish.added"
              class="shrink-0 cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors"
              :class="wish.added
                ? 'life-android-tag'
                : 'bg-[var(--ui-bg)] text-muted hover:text-highlighted'"
              @click="toggleWish(wish.id)"
            >
              {{ wish.added ? '已加入想做' : '加入想做' }}
            </button>
          </li>
        </ul>
      </div>

      <!-- Tab 3: iCloud + ZIP 备份卡片 -->
      <div
        v-else
        class="space-y-2.5"
      >
        <div class="rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3.5 shadow-xs">
          <div class="flex items-center justify-between border-b border-[var(--ui-border-muted)] pb-2">
            <span class="flex items-center gap-1.5 text-xs font-semibold text-highlighted">
              <Icon name="i-lucide-file-archive" class="size-3.5 text-primary" aria-hidden="true" />
              life-backup.zip
            </span>
            <span class="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">本地导出</span>
          </div>
          <ul class="mt-2.5 space-y-1 font-mono text-[11px] text-muted">
            <li>✓ achievements.json</li>
            <li>✓ wishlist.json</li>
            <li>✓ photos/ (原图无损)</li>
          </ul>
        </div>
      </div>
    </template>
  </AppShowcaseTabs>
</template>

<style scoped>
.life-badge-active {
  background: var(--app-accent, var(--ui-primary));
}

.life-android-tag {
  background: color-mix(in srgb, var(--panel-accent) 12%, transparent);
  color: var(--panel-accent);
}
</style>
