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

const todoPlatformTabs: ShowcaseTabItem[] = [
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
    accent: 'monochrome',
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
    accent: 'android',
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
const { copiedKey, failedKey, copy } = useCopyFeedback<'docker'>()
const copiedDockerCmd = computed(() => copiedKey.value === 'docker')
const failedDockerCmd = computed(() => failedKey.value === 'docker')
</script>

<template>
  <AppShowcaseTabs
    section-id="todo-showcase"
    title="全端体验一览"
    :subtitle="landing.eyebrowTag || `${appName} 多端协同`"
    tablist-label="切换端能力预览"
    :tabs="todoPlatformTabs"
  >
    <template #stage="{ tab }">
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
          <span class="android-glance__plus flex size-5 items-center justify-center rounded-md" aria-hidden="true">
            <Icon name="i-lucide-plus" class="size-3.5" />
          </span>
        </div>
        <div class="mt-2.5 space-y-2 text-xs">
          <div class="flex items-center justify-between gap-2 rounded-[var(--ylf-radius-xs)] bg-[var(--ui-bg-muted)]/70 px-2 py-1.5">
            <span class="flex min-w-0 items-center gap-2 text-highlighted">
              <span class="size-3.5 shrink-0 rounded-[4px] border border-[var(--ui-border)]" aria-hidden="true" />
              <span class="truncate">核对季度OKR</span>
            </span>
            <span class="android-glance__time shrink-0 font-mono text-[10px]">18:00</span>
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
          <div class="flex items-center justify-between border-b border-current/15 pb-1.5 font-mono text-[10px] uppercase tracking-wider opacity-75">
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
            class="shrink-0 cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors"
            :class="failedDockerCmd ? 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/10' : 'text-primary hover:bg-primary/10'"
            :aria-label="copiedDockerCmd ? '已复制自建命令' : failedDockerCmd ? '复制失败，请手动复制' : '复制自建命令'"
            @click="copy(SELFHOST_COMMAND, 'docker')"
          >
            {{ copiedDockerCmd ? '已复制' : failedDockerCmd ? '复制失败' : '复制' }}
          </button>
        </div>
      </div>
    </template>
  </AppShowcaseTabs>
</template>

<style scoped>
.android-glance__plus {
  background: color-mix(in srgb, var(--panel-accent) 12%, transparent);
  color: var(--panel-accent);
}

.android-glance__time {
  color: var(--panel-accent);
}

.showcase-progress,
.showcase-checkbox-done {
  background: var(--app-accent, var(--ui-primary));
}

.showcase-checkbox-done {
  border-color: var(--app-accent, var(--ui-primary));
}

@media (prefers-reduced-motion: reduce) {
  .showcase-progress {
    transition: none;
  }
}
</style>
