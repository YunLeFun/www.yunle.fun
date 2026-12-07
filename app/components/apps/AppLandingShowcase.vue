<script setup lang="ts">
import type { AppLandingConfig } from '~/config/app-landings'
import type { AppDetailMeta } from '~/utils/app-detail'

defineProps<{
  landing: AppLandingConfig
  meta: AppDetailMeta
  appName: string
}>()

interface PlatformPreviewTab {
  id: 'web' | 'ios' | 'android' | 'selfhost'
  label: string
  icon: string
  badge: string
  headline: string
  summary: string
  bullets: string[]
}

const todoPlatformTabs: PlatformPreviewTab[] = [
  {
    id: 'web',
    label: 'Web 工作台',
    icon: 'i-lucide-globe',
    badge: 'todo.yunle.fun · PWA',
    headline: '打开即用的全键盘离线工作台',
    summary: '无需等待登录即可在浏览器本地管理清单，支持 PWA 安装、单键快捷键与微软 To Do 一键只读迁移。',
    bullets: [
      '我的一天 + 智能推荐视图，专注当日待办',
      '本地模式与账号分区隔离，登录后一键合并数据',
      '完整 JSON 备份导出与导入，随时掌控个人数据',
    ],
  },
  {
    id: 'ios',
    label: 'iOS / iPadOS',
    icon: 'i-ri-apple-fill',
    badge: 'SwiftUI + WidgetKit',
    headline: '交互式小组件与快捷指令收集',
    summary: '原生 Swift 6 / SwiftUI 打造，适配 iPhone 与 iPad 布局，结合系统能力随手记录与完成任务。',
    bullets: [
      '桌面与锁屏 WidgetKit 交互小组件，直接在桌面勾选完成',
      'Share Extension 系统分享收集 + Siri / App Intents 快捷指令',
      '本地提醒支持通知栏直接完成或推迟 15 分钟',
    ],
  },
  {
    id: 'android',
    label: 'Android',
    icon: 'i-ri-android-fill',
    badge: 'Compose + Glance',
    headline: '3 款可拉伸桌面小组件 + 离线同步',
    summary: '基于 Kotlin + Jetpack Compose 与 Material 3 构建，SQLite 本地持久化配合 Keystore 安全令牌。',
    bullets: [
      '内置「待办清单 / 我的一天 / 快速添加」3 款 Glance 小组件',
      '支持系统分享接收、本地定时闹钟提醒与通知栏快捷操作',
      '支持与云乐坊账号增量游标同步，离线编辑恢复联网自动合并',
    ],
  },
  {
    id: 'selfhost',
    label: '开源自建 & 墨水屏',
    icon: 'i-lucide-server',
    badge: 'Docker · Workers · Dot.',
    headline: '完全可自托管的开源协议栈',
    summary: '统一 TypeScript 后端可部署至 Docker 单容器或 Cloudflare Workers + D1，同时开放标准 OpenAPI 3.1。',
    bullets: [
      '三端客户端支持覆盖指向自建 Auth / Sync API 端点',
      '内置 Dot. Text API 外部集成，自动将今日待办推送至墨水屏',
      '提供在线交互文档与机器可读 OpenAPI 3.1.0 规范',
    ],
  },
]

const activeTabId = ref<PlatformPreviewTab['id']>('web')
const tabButtonRefs = ref<Array<HTMLButtonElement | null>>([])

interface DemoTaskItem {
  id: string
  title: string
  done: boolean
}

const demoTasks = ref<DemoTaskItem[]>([
  { id: 'release', title: '整理本周产品发布清单', done: true },
  { id: 'widget', title: '同步 iOS 小组件状态', done: false },
  { id: 'backup', title: '导出本地 JSON 备份', done: false },
])

const demoCompletedCount = computed(() => demoTasks.value.filter(task => task.done).length)
const demoProgressPercent = computed(() =>
  Math.round((demoCompletedCount.value / demoTasks.value.length) * 100),
)

function toggleDemoTask(id: string) {
  const target = demoTasks.value.find(item => item.id === id)
  if (target)
    target.done = !target.done
}

const SELFHOST_COMMAND = 'docker compose up -d'
const copiedDockerCmd = shallowRef(false)
let dockerCopyTimer: ReturnType<typeof setTimeout> | undefined

onBeforeUnmount(() => {
  if (dockerCopyTimer !== undefined)
    clearTimeout(dockerCopyTimer)
})

async function copyDockerCommand() {
  if (!import.meta.client)
    return
  try {
    if (navigator.clipboard?.writeText)
      await navigator.clipboard.writeText(SELFHOST_COMMAND)
    copiedDockerCmd.value = true
    if (dockerCopyTimer !== undefined)
      clearTimeout(dockerCopyTimer)
    dockerCopyTimer = setTimeout(() => {
      copiedDockerCmd.value = false
    }, 2000)
  }
  catch {
    // Clipboard unavailable; leave silent.
  }
}

function handleTabKeydown(event: KeyboardEvent, index: number) {
  let nextIndex: number | null = null
  if (event.key === 'ArrowRight')
    nextIndex = (index + 1) % todoPlatformTabs.length
  else if (event.key === 'ArrowLeft')
    nextIndex = (index - 1 + todoPlatformTabs.length) % todoPlatformTabs.length
  else if (event.key === 'Home')
    nextIndex = 0
  else if (event.key === 'End')
    nextIndex = todoPlatformTabs.length - 1

  if (nextIndex === null)
    return
  event.preventDefault()
  const targetTab = todoPlatformTabs[nextIndex]
  if (!targetTab)
    return
  activeTabId.value = targetTab.id
  tabButtonRefs.value[nextIndex]?.focus()
}
</script>

<template>
  <div class="space-y-10">
    <!-- 个性化定制预览区：多端能力交互切换 -->
    <section
      v-if="landing.customShowcase === 'todo-multiplatform'"
      aria-labelledby="showcase-title"
      class="space-y-4"
    >
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="showcase-title" class="app-detail-label mb-0!">
          全端体验一览
        </h2>
        <span class="text-xs text-dimmed">
          {{ landing.eyebrowTag || `${appName} 多端协同` }}
        </span>
      </div>

      <div class="landing-showcase rounded-[var(--ylf-radius-lg)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg-elevated)]/65 p-4 sm:p-5">
        <div
          role="tablist"
          aria-label="切换端能力预览"
          class="landing-tablist"
        >
          <button
            v-for="(tab, index) in todoPlatformTabs"
            :id="`todo-showcase-tab-${tab.id}`"
            :key="tab.id"
            ref="tabButtonRefs"
            type="button"
            role="tab"
            :aria-selected="activeTabId === tab.id"
            :aria-controls="`todo-showcase-panel-${tab.id}`"
            :tabindex="activeTabId === tab.id ? 0 : -1"
            class="landing-tab"
            :class="{ 'is-active': activeTabId === tab.id }"
            @click="activeTabId = tab.id"
            @keydown="handleTabKeydown($event, index)"
          >
            <Icon
              :name="tab.icon"
              class="landing-tab__icon size-3.5 shrink-0"
              aria-hidden="true"
            />
            <span>{{ tab.label }}</span>
          </button>
        </div>

        <div class="landing-tabpanels mt-4 border-t border-[var(--ui-border-muted)] pt-4">
          <div
            v-for="tab in todoPlatformTabs"
            :id="`todo-showcase-panel-${tab.id}`"
            :key="tab.id"
            role="tabpanel"
            :aria-labelledby="`todo-showcase-tab-${tab.id}`"
            :aria-hidden="activeTabId !== tab.id"
            :inert="activeTabId !== tab.id || undefined"
            class="landing-tabpanel"
            :class="{ 'is-active': activeTabId === tab.id }"
          >
            <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_16.5rem] lg:items-center">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="landing-showcase__badge font-mono text-[11px] font-medium">
                    {{ tab.badge }}
                  </span>
                </div>
                <h3 class="mt-1.5 text-base font-semibold text-highlighted">
                  {{ tab.headline }}
                </h3>
                <p class="mt-1 text-sm leading-relaxed text-muted">
                  {{ tab.summary }}
                </p>
                <ul class="mt-3 space-y-1.5">
                  <li
                    v-for="bullet in tab.bullets"
                    :key="bullet"
                    class="flex items-start gap-2 text-xs leading-relaxed text-muted"
                  >
                    <Icon
                      name="i-lucide-check"
                      class="landing-showcase__check mt-0.5 size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{{ bullet }}</span>
                  </li>
                </ul>
              </div>

              <!-- 轻量交互预览舞台（按端定制，零图片请求） -->
              <div class="shrink-0">
                <!-- Web: 可点击「我的一天」任务试玩 -->
                <div
                  v-if="tab.id === 'web'"
                  class="showcase-mockup rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3.5 shadow-xs"
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="flex items-center gap-1.5 text-xs font-semibold text-highlighted">
                      <Icon name="i-lucide-sun" class="size-3.5 text-amber-500" aria-hidden="true" />
                      我的一天
                    </span>
                    <span class="font-mono text-[11px] text-dimmed tabular-nums">
                      已完成 {{ demoCompletedCount }} / {{ demoTasks.length }}
                    </span>
                  </div>
                  <div class="mt-2 h-1 overflow-hidden rounded-full bg-[var(--ui-bg-muted)]">
                    <div
                      class="showcase-progress h-full rounded-full transition-[width] duration-200"
                      :style="{ width: `${demoProgressPercent}%` }"
                    />
                  </div>
                  <ul class="mt-3 space-y-1.5">
                    <li v-for="task in demoTasks" :key="task.id">
                      <button
                        type="button"
                        data-testid="todo-demo-task"
                        :aria-pressed="task.done"
                        class="flex w-full cursor-pointer items-center gap-2 rounded-[var(--ylf-radius-xs)] px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--ylf-surface-hover)]"
                        @click="toggleDemoTask(task.id)"
                      >
                        <span
                          class="flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors"
                          :class="task.done
                            ? 'showcase-checkbox-done text-white'
                            : 'border-[var(--ui-border)] bg-transparent'"
                          aria-hidden="true"
                        >
                          <Icon v-if="task.done" name="i-lucide-check" class="size-2.5" />
                        </span>
                        <span
                          class="truncate"
                          :class="task.done ? 'text-dimmed line-through' : 'text-highlighted'"
                        >
                          {{ task.title }}
                        </span>
                      </button>
                    </li>
                  </ul>
                </div>

                <!-- iOS: WidgetKit 毛玻璃小组件 + 锁屏快速胶囊 -->
                <div
                  v-else-if="tab.id === 'ios'"
                  class="space-y-2.5"
                >
                  <div class="rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3.5 shadow-xs">
                    <div class="flex items-center justify-between">
                      <span class="text-xs font-semibold text-highlighted">我的一天</span>
                      <span class="rounded-full bg-[var(--ui-bg-muted)] px-1.5 py-0.5 font-mono text-[10px] text-muted">
                        WidgetKit
                      </span>
                    </div>
                    <div class="mt-2.5 space-y-2 text-xs">
                      <div class="flex items-center gap-2 text-highlighted">
                        <span class="size-3.5 rounded-full border-2 border-primary" aria-hidden="true" />
                        <span class="truncate">买牛奶与咖啡豆</span>
                      </div>
                      <div class="flex items-center gap-2 text-dimmed line-through">
                        <span class="flex size-3.5 items-center justify-center rounded-full bg-primary text-white" aria-hidden="true">
                          <Icon name="i-lucide-check" class="size-2.5" />
                        </span>
                        <span class="truncate">提交周报与总结</span>
                      </div>
                    </div>
                  </div>
                  <div class="flex items-center justify-between rounded-full border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] px-3 py-1.5 text-[11px] text-muted">
                    <span class="flex items-center gap-1.5">
                      <Icon name="i-lucide-plus-circle" class="size-3.5 text-primary" aria-hidden="true" />
                      锁屏快速添加待办
                    </span>
                    <span class="font-mono text-[10px] text-dimmed">Siri</span>
                  </div>
                </div>

                <!-- Android: Material 3 Glance 小组件卡片 -->
                <div
                  v-else-if="tab.id === 'android'"
                  class="rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3.5 shadow-xs"
                >
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-semibold text-highlighted">今日计划</span>
                    <span class="flex size-5 items-center justify-center rounded-md bg-primary/12 text-primary" aria-hidden="true">
                      <Icon name="i-lucide-plus" class="size-3.5" />
                    </span>
                  </div>
                  <div class="mt-2.5 space-y-2 text-xs">
                    <div class="flex items-center justify-between gap-2 rounded-[var(--ylf-radius-xs)] bg-[var(--ui-bg-muted)]/70 px-2 py-1.5">
                      <span class="flex min-w-0 items-center gap-2 text-highlighted">
                        <span class="size-3.5 shrink-0 rounded-[4px] border border-[var(--ui-border)]" aria-hidden="true" />
                        <span class="truncate">核对季度OKR</span>
                      </span>
                      <span class="shrink-0 font-mono text-[10px] text-primary">18:00</span>
                    </div>
                    <div class="flex items-center gap-2 px-2 py-1 text-muted">
                      <span class="size-3.5 shrink-0 rounded-[4px] border border-[var(--ui-border)]" aria-hidden="true" />
                      <span class="truncate">整理周末出行物品</span>
                    </div>
                  </div>
                </div>

                <!-- Self-host & Dot.: 墨水屏效果 + 一键复制命令 -->
                <div
                  v-else
                  class="space-y-2.5"
                >
                  <div class="rounded-[var(--ylf-radius)] border-2 border-zinc-800/85 bg-zinc-100 p-3 text-zinc-900 dark:border-zinc-300/75 dark:bg-zinc-900 dark:text-zinc-100">
                    <div class="flex items-center justify-between border-b border-current/15 pb-1.5 text-[10px] font-mono uppercase tracking-wider opacity-75">
                      <span>DOT. E-INK</span>
                      <span>TODAY · 2 OPEN</span>
                    </div>
                    <ul class="mt-2 space-y-1 font-mono text-[11px]">
                      <li>[ ] 完成多端协议验收</li>
                      <li>[ ] 备份每周待办归档</li>
                    </ul>
                  </div>

                  <div class="flex items-center justify-between gap-2 rounded-[var(--ylf-radius-sm)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] px-2.5 py-1.5">
                    <code class="truncate font-mono text-[11px] text-highlighted">
                      {{ SELFHOST_COMMAND }}
                    </code>
                    <button
                      type="button"
                      class="shrink-0 cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium text-primary transition-colors hover:bg-primary/10"
                      :aria-label="copiedDockerCmd ? '已复制自建命令' : '复制自建命令'"
                      @click="copyDockerCommand"
                    >
                      {{ copiedDockerCmd ? '已复制' : '复制' }}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 核心特性网格 -->
    <section v-if="landing.highlights.length" aria-labelledby="highlights-title" class="space-y-4">
      <h2 id="highlights-title" class="app-detail-label mb-0!">
        核心特性
      </h2>
      <div class="grid gap-3.5 sm:grid-cols-2">
        <div
          v-for="item in landing.highlights"
          :key="item.title"
          class="highlight-card relative overflow-hidden rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg-elevated)]/45 p-4"
        >
          <span class="highlight-card__hairline" aria-hidden="true" />
          <div class="flex items-center gap-2.5">
            <span class="highlight-card__icon flex size-7 shrink-0 items-center justify-center rounded-[var(--ylf-radius-xs)]">
              <Icon :name="item.icon" class="size-4" aria-hidden="true" />
            </span>
            <h3 class="text-sm font-semibold text-highlighted">
              {{ item.title }}
            </h3>
          </div>
          <p class="mt-2 text-xs leading-relaxed text-muted">
            {{ item.description }}
          </p>
        </div>
      </div>
    </section>

    <!-- 用户向使用说明与文档导流 -->
    <section v-if="landing.guides.length || meta.docsUrl" aria-labelledby="guides-title" class="space-y-4">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="guides-title" class="app-detail-label mb-0!">
          使用说明
        </h2>
        <a
          v-if="meta.docsUrl"
          :href="meta.docsUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          <span>查看开发者与自建文档</span>
          <Icon name="i-lucide-arrow-up-right" class="size-3.5" aria-hidden="true" />
        </a>
      </div>

      <div class="divide-y divide-[var(--ui-border-muted)] rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)]">
        <details
          v-for="(guide, idx) in landing.guides"
          :key="guide.title"
          :open="idx === 0"
          class="group p-4 transition-colors hover:bg-[var(--ylf-surface-hover)]/40"
        >
          <summary class="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-highlighted">
            <span class="flex items-center gap-2.5">
              <span class="rounded bg-[var(--ui-bg-muted)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-dimmed">
                {{ String(idx + 1).padStart(2, '0') }}
              </span>
              <span>{{ guide.title }}</span>
            </span>
            <Icon
              name="i-lucide-chevron-down"
              class="size-4 shrink-0 text-muted transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <p class="mt-2.5 pl-8 text-xs leading-relaxed text-muted">
            {{ guide.summary }}
          </p>
          <ol v-if="guide.steps?.length" class="mt-2 list-decimal space-y-1 pl-12 text-xs leading-relaxed text-muted">
            <li v-for="step in guide.steps" :key="step">
              {{ step }}
            </li>
          </ol>
        </details>
      </div>
    </section>
  </div>
</template>

<style scoped>
.landing-tablist {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  padding: 0.25rem;
  border: 1px solid var(--ui-border-muted);
  border-radius: var(--ylf-radius);
  background: var(--ui-bg-muted);
}

.landing-tab {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.4375rem 0.75rem;
  border-radius: var(--ylf-radius-sm);
  color: var(--ui-text-muted);
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
  outline: none;
  user-select: none;
  transition:
    background-color 140ms var(--ylf-ease-standard),
    color 140ms var(--ylf-ease-standard),
    box-shadow 140ms var(--ylf-ease-standard);
}

.landing-tab:hover:not(.is-active) {
  color: var(--ui-text-highlighted);
}

.landing-tab:focus-visible {
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--app-accent, var(--ui-primary)) 45%, transparent);
}

.landing-tab.is-active {
  background: var(--ui-bg);
  color: var(--ui-text-highlighted);
  box-shadow:
    0 1px 2px rgb(0 0 0 / 6%),
    inset 0 0 0 1px var(--ui-border-muted);
}

.dark .landing-tab.is-active {
  background: var(--ylf-surface-hover);
  box-shadow:
    0 1px 2px rgb(0 0 0 / 28%),
    inset 0 0 0 1px var(--ui-border);
}

.landing-tab.is-active .landing-tab__icon {
  color: var(--app-accent, var(--ui-primary));
}

/* Stack all tabpanels in one grid cell so icons stay mounted and height stays constant. */
.landing-tabpanels {
  display: grid;
}

.landing-tabpanel {
  grid-area: 1 / 1;
  min-width: 0;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition:
    opacity 150ms var(--ylf-ease-standard),
    visibility 0ms linear 150ms;
}

.landing-tabpanel.is-active {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transition:
    opacity 150ms var(--ylf-ease-standard),
    visibility 0ms linear 0ms;
}

.landing-showcase__badge,
.landing-showcase__check {
  color: var(--app-accent, var(--ui-primary));
}

.showcase-progress,
.showcase-checkbox-done {
  background: var(--app-accent, var(--ui-primary));
}

.showcase-checkbox-done {
  border-color: var(--app-accent, var(--ui-primary));
}

.highlight-card {
  transition:
    transform var(--ylf-duration-fast) var(--ylf-ease-standard),
    border-color var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.highlight-card__hairline {
  position: absolute;
  inset: 0 18% auto;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    color-mix(in srgb, var(--app-accent, var(--ui-primary)) 45%, transparent),
    transparent
  );
  opacity: 0.7;
  pointer-events: none;
}

.highlight-card__icon {
  background: color-mix(in srgb, var(--app-accent, var(--ui-primary)) 12%, transparent);
  color: var(--app-accent, var(--ui-primary));
}

@media (hover: hover) and (pointer: fine) {
  .highlight-card:hover {
    transform: translateY(-2px);
    border-color: color-mix(in srgb, var(--app-accent, var(--ui-primary)) 28%, var(--ui-border));
  }
}

@media (prefers-reduced-motion: reduce) {
  .landing-tab,
  .landing-tabpanel,
  .highlight-card,
  .showcase-progress,
  .group summary svg {
    transition: none;
  }

  .highlight-card:hover {
    transform: none;
  }
}
</style>
