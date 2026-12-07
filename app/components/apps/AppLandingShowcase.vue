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
const activeTab = computed(
  () => todoPlatformTabs.find(tab => tab.id === activeTabId.value) ?? todoPlatformTabs[0]!,
)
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
          class="flex flex-wrap gap-1.5"
        >
          <button
            v-for="tab in todoPlatformTabs"
            :key="tab.id"
            type="button"
            role="tab"
            :aria-selected="activeTabId === tab.id"
            class="inline-flex items-center gap-1.5 rounded-[var(--ylf-radius-sm)] px-3 py-1.5 text-xs font-medium transition-colors"
            :class="activeTabId === tab.id
              ? 'bg-primary text-white shadow-xs'
              : 'text-muted hover:bg-[var(--ylf-surface-hover)] hover:text-highlighted'"
            @click="activeTabId = tab.id"
          >
            <Icon :name="tab.icon" class="size-3.5 shrink-0" aria-hidden="true" />
            <span>{{ tab.label }}</span>
          </button>
        </div>

        <div role="tabpanel" class="mt-4 border-t border-[var(--ui-border-muted)] pt-4">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono text-[11px] font-medium text-primary">
              {{ activeTab.badge }}
            </span>
          </div>
          <h3 class="mt-1.5 text-base font-semibold text-highlighted">
            {{ activeTab.headline }}
          </h3>
          <p class="mt-1 text-sm leading-relaxed text-muted">
            {{ activeTab.summary }}
          </p>
          <ul class="mt-3 space-y-1.5">
            <li
              v-for="bullet in activeTab.bullets"
              :key="bullet"
              class="flex items-start gap-2 text-xs leading-relaxed text-muted"
            >
              <Icon name="i-lucide-check" class="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span>{{ bullet }}</span>
            </li>
          </ul>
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
          class="rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg-elevated)]/40 p-4"
        >
          <div class="flex items-center gap-2.5">
            <span class="flex size-7 shrink-0 items-center justify-center rounded-[var(--ylf-radius-xs)] bg-primary/10 text-primary">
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
          class="group p-4"
        >
          <summary class="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-highlighted">
            <span>{{ guide.title }}</span>
            <Icon
              name="i-lucide-chevron-down"
              class="size-4 shrink-0 text-muted transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <p class="mt-2 text-xs leading-relaxed text-muted">
            {{ guide.summary }}
          </p>
          <ol v-if="guide.steps?.length" class="mt-2.5 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-muted">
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
@media (prefers-reduced-motion: reduce) {
  .group summary svg {
    transition: none;
  }
}
</style>
