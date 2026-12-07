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

const cookTabs: ShowcaseTabItem[] = [
  {
    id: 'web',
    label: 'Web 食用手册',
    icon: 'i-lucide-globe',
    badge: 'cook.yunyoujun.cn · PWA',
    headline: '选食材 → 找菜谱 → 打开做法，零门槛即开即用',
    summary: '围绕“这一餐能做什么”保持极简找菜路径，无需登录即可按手边食材、厨具与忌口快速筛选。',
    bullets: [
      '支持蔬菜 / 肉类 / 厨具组合匹配，与饮食目标、带饭场景筛选',
      '保留收藏夹、浏览历史与私人菜谱编辑能力',
      '支持 PWA 安装到桌面或手机主屏幕，做菜时随时查步',
    ],
  },
  {
    id: 'ios',
    label: 'iOS 云食册',
    icon: 'i-ri-apple-fill',
    badge: 'App Store 已上架 · SwiftUI',
    headline: '记录冰箱库存，让每次买菜和下厨无缝衔接',
    summary: 'App Store 原生「云食册」承接“持续管理自己的厨房”，从库存盘点到逐步烹饪计时一气呵成。',
    bullets: [
      '记录冰箱已有食材，直接匹配可做菜谱减少浪费',
      '深入打磨逐步烹饪引导、计时器与离线菜谱资料',
      '支持自定义私人菜谱整理与本地文件导入导出',
    ],
    accent: 'monochrome',
  },
  {
    id: 'android',
    label: 'Android 预览',
    icon: 'i-ri-android-fill',
    badge: 'Kotlin + Compose + Material 3',
    headline: '原生离线找菜，逐步对齐完整厨房工作台',
    summary: '独立原生 Android 工程（基于 Jetpack Compose 与 Room）持续推进中，核心找菜流程无需登录即可离线运行。',
    bullets: [
      '与 Web / iOS 共用同一份内置菜谱数据与筛选规则',
      '本地 Room 持久化收藏、历史与常备调料偏好',
      'Material 3 深浅主题自适应手机与平板布局',
    ],
    accent: 'android',
  },
  {
    id: 'selfhost',
    label: '开源数据 & 自建',
    icon: 'i-lucide-server',
    badge: 'Docker · 飞书 / CSV · 开源',
    headline: '轻量容器部署与公开菜谱数据共创',
    summary: 'Web 应用与菜谱转换工具链全部开源，支持 Docker Compose 一键部署或按自有菜谱表格构建数据。',
    bullets: [
      '内置 pnpm fetch / convert 命令整理飞书或本地 CSV 菜谱',
      '单命令启动 Docker 容器，自建家庭或团队私人食谱站',
      '支持通过公开投稿表格补充家常菜与居家做法',
    ],
  },
]

// ── Tab 1: Interactive ingredient-to-recipe matcher ──
const ingredients = ['番茄', '鸡蛋', '土豆', '牛肉'] as const
type Ingredient = (typeof ingredients)[number]

const selectedIngredients = ref<Ingredient[]>(['番茄', '鸡蛋'])

interface DemoRecipe {
  title: string
  needs: Ingredient[]
  tool: string
}

const demoRecipes: DemoRecipe[] = [
  { title: '番茄炒蛋', needs: ['番茄', '鸡蛋'], tool: '炒锅' },
  { title: '番茄土豆汤', needs: ['番茄', '土豆'], tool: '汤锅' },
  { title: '土豆炖牛腩', needs: ['土豆', '牛肉'], tool: '高压锅' },
  { title: '滑蛋牛肉饭', needs: ['鸡蛋', '牛肉'], tool: '平底锅' },
  { title: '番茄牛腩煲', needs: ['番茄', '牛肉'], tool: '砂锅' },
  { title: '土豆烘蛋', needs: ['鸡蛋', '土豆'], tool: '空气炸锅' },
]

function toggleIngredient(item: Ingredient) {
  if (selectedIngredients.value.includes(item))
    selectedIngredients.value = selectedIngredients.value.filter(entry => entry !== item)
  else
    selectedIngredients.value = [...selectedIngredients.value, item]
}

const matchedRecipes = computed(() => {
  const picked = new Set(selectedIngredients.value)
  return demoRecipes.filter(recipe =>
    recipe.needs.every(need => picked.has(need)),
  )
})

// ── Tab 4: Copyable Docker command ──
const DOCKER_COMMAND = 'docker compose up -d --build'
const { copiedKey, failedKey, copy } = useCopyFeedback<'docker'>()
const copiedDockerCmd = computed(() => copiedKey.value === 'docker')
const failedDockerCmd = computed(() => failedKey.value === 'docker')
</script>

<template>
  <AppShowcaseTabs
    section-id="cook-showcase"
    title="全端厨房体验"
    :subtitle="landing.eyebrowTag || `${appName} 全端能力`"
    tablist-label="切换厨房能力预览"
    :tabs="cookTabs"
  >
    <template #stage="{ tab }">
      <!-- Tab 1: Web 互动选食材找菜 -->
      <div
        v-if="tab.id === 'web'"
        class="rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3.5 shadow-xs"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="flex items-center gap-1.5 text-xs font-semibold text-highlighted">
            <Icon name="i-lucide-chef-hat" class="size-3.5 text-amber-500" aria-hidden="true" />
            选食材找菜
          </span>
          <span class="font-mono text-[11px] text-dimmed tabular-nums">
            匹配 {{ matchedRecipes.length }} 道菜谱
          </span>
        </div>

        <div class="mt-2.5 flex flex-wrap gap-1.5">
          <button
            v-for="item in ingredients"
            :key="item"
            type="button"
            data-testid="cook-ingredient-chip"
            :aria-pressed="selectedIngredients.includes(item)"
            class="cursor-pointer rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors"
            :class="selectedIngredients.includes(item)
              ? 'cook-chip-active border-transparent text-white'
              : 'border-[var(--ui-border-muted)] bg-[var(--ui-bg-muted)] text-muted hover:text-highlighted'"
            @click="toggleIngredient(item)"
          >
            {{ item }}
          </button>
        </div>

        <ul v-if="matchedRecipes.length" class="mt-3 space-y-1.5">
          <li
            v-for="recipe in matchedRecipes.slice(0, 3)"
            :key="recipe.title"
            class="flex items-center justify-between gap-2 rounded-[var(--ylf-radius-xs)] bg-[var(--ui-bg-muted)]/60 px-2.5 py-1.5 text-xs"
          >
            <span class="truncate font-medium text-highlighted">{{ recipe.title }}</span>
            <span class="shrink-0 font-mono text-[10px] text-dimmed">{{ recipe.tool }}</span>
          </li>
        </ul>
        <p v-else class="mt-3 rounded-[var(--ylf-radius-xs)] bg-[var(--ui-bg-muted)]/40 px-2.5 py-2 text-center text-xs text-dimmed">
          至少选择 2 种食材试试看
        </p>
      </div>

      <!-- Tab 2: iOS 云食册冰箱与逐步烹饪 -->
      <div
        v-else-if="tab.id === 'ios'"
        class="space-y-2.5"
      >
        <div class="rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3.5 shadow-xs">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-highlighted">云食册 · 我的冰箱</span>
            <span class="rounded-full bg-[var(--ui-bg-muted)] px-1.5 py-0.5 font-mono text-[10px] text-muted">
              App Store
            </span>
          </div>
          <div class="mt-2.5 space-y-2 text-xs">
            <div class="flex items-center justify-between rounded-[var(--ylf-radius-xs)] bg-[var(--ui-bg-muted)]/60 px-2.5 py-1.5">
              <span class="text-highlighted">🍅 番茄 · 鸡蛋</span>
              <span class="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">可做 3 道</span>
            </div>
            <div class="flex items-center justify-between px-2.5 py-1 text-muted">
              <span>⏱️ 逐步烹饪计时</span>
              <span class="font-mono text-[10px] text-dimmed">03:20</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Tab 3: Android Compose 离线找菜 -->
      <div
        v-else-if="tab.id === 'android'"
        class="rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3.5 shadow-xs"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold text-highlighted">离线菜谱库</span>
          <span class="cook-android-badge rounded px-1.5 py-0.5 font-mono text-[10px]">
            Compose
          </span>
        </div>
        <div class="mt-2.5 space-y-2 text-xs">
          <div class="flex items-center justify-between rounded-[var(--ylf-radius-xs)] bg-[var(--ui-bg-muted)]/70 px-2 py-1.5">
            <span class="text-highlighted">Room 本地持久化</span>
            <span class="font-mono text-[10px] text-dimmed">离线可用</span>
          </div>
          <div class="flex items-center justify-between px-2 py-1 text-muted">
            <span>常备调料与忌口过滤</span>
            <span class="font-mono text-[10px] text-dimmed">Material 3</span>
          </div>
        </div>
      </div>

      <!-- Tab 4: Docker 自建 -->
      <div
        v-else
        class="space-y-2.5"
      >
        <div class="rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3 shadow-xs">
          <div class="flex items-center justify-between border-b border-[var(--ui-border-muted)] pb-1.5 font-mono text-[10px] text-dimmed">
            <span>COOK PIPELINE</span>
            <span>MIT</span>
          </div>
          <ul class="mt-2 space-y-1 font-mono text-[11px] text-muted">
            <li>1. pnpm fetch / convert</li>
            <li>2. docker compose build</li>
          </ul>
        </div>

        <div class="flex items-center justify-between gap-2 rounded-[var(--ylf-radius-sm)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] px-2.5 py-1.5">
          <code class="truncate font-mono text-[11px] text-highlighted">
            {{ DOCKER_COMMAND }}
          </code>
          <button
            type="button"
            data-testid="cook-copy-docker"
            class="shrink-0 cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors"
            :class="failedDockerCmd ? 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/10' : 'text-primary hover:bg-primary/10'"
            :aria-label="copiedDockerCmd ? '已复制部署命令' : failedDockerCmd ? '复制失败，请手动复制' : '复制部署命令'"
            @click="copy(DOCKER_COMMAND, 'docker')"
          >
            {{ copiedDockerCmd ? '已复制' : failedDockerCmd ? '复制失败' : '复制' }}
          </button>
        </div>
      </div>
    </template>
  </AppShowcaseTabs>
</template>

<style scoped>
.cook-chip-active {
  background: var(--app-accent, var(--ui-primary));
}

.cook-android-badge {
  background: color-mix(in srgb, var(--panel-accent) 12%, transparent);
  color: var(--panel-accent);
}
</style>
