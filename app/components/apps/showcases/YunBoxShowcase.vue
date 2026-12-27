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

const yunboxTabs: ShowcaseTabItem[] = [
  {
    id: 'inspect',
    label: '推送检查',
    icon: 'i-lucide-shield-alert',
    badge: 'pre-push · 预算护栏',
    headline: '推送前先看清 Git 包与 LFS 体积',
    summary: '自动拦截超限大文件误入 Git 历史，清晰区分代码提交包与 LFS 素材预算，推送前支持原生确认弹窗。',
    bullets: [
      '分别追踪 Git pack、LFS 增量与单文件体积预算',
      '超限文件直接标出路径与大小，支持一键排查原因',
      '保留原有 pre-push 钩子链，按仓库或全局启用确认框',
    ],
  },
  {
    id: 'storage',
    label: '直连存储',
    icon: 'i-lucide-cloud-upload',
    badge: 'COS · R2 · S3 / MinIO',
    headline: '代码进 Git，素材直传你自己的对象存储',
    summary: '兼容 Git LFS 自定义传输协议，凭据保存在本机系统钥匙串或凭据管理器中，不经第三方中转。',
    bullets: [
      '支持腾讯云 COS、Cloudflare R2 与任意 AWS S3 兼容服务',
      '仓库仅保留轻量指针文件，clone 与拉取保持飞快',
      '内置存储前缀建议与连接检测，新仓库几分钟接入',
    ],
  },
  {
    id: 'desktop',
    label: '双端原生',
    icon: 'i-lucide-laptop',
    badge: 'macOS SwiftUI · Windows WinUI 3',
    headline: 'macOS 与 Windows 各自原生的极致体验',
    summary: '不套壳、不常驻重型浏览器内核，直接接入系统托盘、原生对话框与系统级凭据存储。',
    bullets: [
      'macOS 通用版（Apple Silicon + Intel），支持 Sparkle 自动更新',
      'Windows 11 WinUI 3 自包含客户端，支持托盘冻结管理与变更预览',
      '统一对接 yunbox CLI v1 协议，检查结果与历史随时回看',
    ],
  },
  {
    id: 'cli',
    label: 'CLI & 自动化',
    icon: 'i-lucide-terminal',
    badge: 'npm · 开源协议',
    headline: '跨平台命令行工具，CI 与 AI 工作流友好',
    summary: '一行命令完成安装、仓库体检、钩子挂载与冻结时段管理，输出结构化结果方便脚本与 Agent 接入。',
    bullets: [
      '支持 macOS、Windows 与 Linux，附带 Git LFS 传输代理',
      '可设定工作日冻结窗口，防止误操作推送大素材',
      '开源 MIT/协议透明，不绑定云乐坊托管空间',
    ],
  },
]

const inspectMode = ref<'ok' | 'blocked'>('blocked')

const inspectSnapshot = computed(() => inspectMode.value === 'ok'
  ? {
      statusLabel: '允许推送',
      statusClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
      gitPack: { used: '142 KiB', limit: '900 KiB', percent: 16, over: false },
      lfs: { used: '24.6 MiB', limit: '100 MiB', percent: 25, over: false },
      maxFile: { used: '6.4 MiB', limit: '10 MiB', percent: 64, over: false },
      files: [
        { path: 'src/scene/hero.ts', kind: 'Git', size: '18 KiB', ok: true },
        { path: 'assets/banner.webp', kind: 'LFS', size: '6.4 MiB', ok: true },
      ],
    }
  : {
      statusLabel: '超限已拦截',
      statusClass: 'text-rose-600 dark:text-rose-400 bg-rose-500/10',
      gitPack: { used: '14.2 MiB', limit: '900 KiB', percent: 100, over: true },
      lfs: { used: '112 MiB', limit: '100 MiB', percent: 100, over: true },
      maxFile: { used: '18.5 MiB', limit: '10 MiB', percent: 100, over: true },
      files: [
        { path: 'public/trailer.mp4', kind: 'Git', size: '14.0 MiB', ok: false },
        { path: 'art/key-visual.psd', kind: 'LFS', size: '18.5 MiB', ok: false },
      ],
    })

const storageProvider = ref<'cos' | 'r2' | 's3'>('cos')
const storageDetails = {
  cos: { label: '腾讯云 COS', endpoint: 'cos.ap-shanghai.myqcloud.com', note: '国内上传下载高速直连，适合团队协作仓库。' },
  r2: { label: 'Cloudflare R2', endpoint: 'account.r2.cloudflarestorage.com', note: '零 egress 出口流量费，适合公开素材与分发。' },
  s3: { label: 'AWS S3 / MinIO', endpoint: 's3.example.com', note: '兼容私有化 MinIO 与标准 S3 对象存储实例。' },
} as const

const desktopOs = ref<'windows' | 'macos'>('windows')

const cliCommands = [
  { key: 'install' as const, label: '安装 CLI', cmd: 'npm install -g yunbox' },
  { key: 'inspect' as const, label: '推送前体检', cmd: 'yunbox inspect --push' },
  { key: 'hook' as const, label: '挂载确认弹窗', cmd: 'yunbox hook install --confirm' },
  { key: 'freeze' as const, label: '设置冻结窗口', cmd: 'yunbox freeze set "Mo-Fr 09:00-18:00"' },
]

const { copiedKey, failedKey, copy } = useCopyFeedback<'install' | 'inspect' | 'hook' | 'freeze'>()
</script>

<template>
  <AppShowcaseTabs
    section-id="yunbox-showcase"
    title="工作流一览"
    :subtitle="landing.eyebrowTag || `${appName} 工作流预览`"
    tablist-label="切换云匣功能预览"
    :tabs="yunboxTabs"
  >
    <template #stage="{ tab }">
      <!-- 推送检查 -->
      <div
        v-if="tab.id === 'inspect'"
        class="rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3.5 shadow-xs"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="inline-flex rounded-[var(--ylf-radius-xs)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg-muted)] p-0.5 text-[11px]">
            <button
              type="button"
              data-testid="yunbox-inspect-ok"
              class="cursor-pointer rounded px-2 py-0.5 font-medium transition-colors"
              :class="inspectMode === 'ok' ? 'bg-[var(--ui-bg)] text-highlighted shadow-2xs' : 'text-muted'"
              @click="inspectMode = 'ok'"
            >
              正常通过
            </button>
            <button
              type="button"
              data-testid="yunbox-inspect-blocked"
              class="cursor-pointer rounded px-2 py-0.5 font-medium transition-colors"
              :class="inspectMode === 'blocked' ? 'bg-[var(--ui-bg)] text-highlighted shadow-2xs' : 'text-muted'"
              @click="inspectMode = 'blocked'"
            >
              超限拦截
            </button>
          </div>
          <span
            class="rounded-full px-2 py-0.5 text-[10px] font-semibold"
            :class="inspectSnapshot.statusClass"
          >
            {{ inspectSnapshot.statusLabel }}
          </span>
        </div>

        <div class="mt-3 space-y-2 text-[11px]">
          <div
            v-for="meter in [
              { label: 'Git 包', data: inspectSnapshot.gitPack },
              { label: 'LFS 增量', data: inspectSnapshot.lfs },
              { label: '单文件', data: inspectSnapshot.maxFile },
            ]"
            :key="meter.label"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-muted">{{ meter.label }}</span>
              <span
                class="font-mono tabular-nums"
                :class="meter.data.over ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-highlighted'"
              >
                {{ meter.data.used }} / {{ meter.data.limit }}
              </span>
            </div>
            <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--ui-bg-muted)]">
              <div
                class="h-full rounded-full transition-[width] duration-200"
                :class="meter.data.over ? 'bg-rose-500' : 'showcase-bar'"
                :style="{ width: `${meter.data.percent}%` }"
              />
            </div>
          </div>
        </div>

        <ul class="mt-3 space-y-1 border-t border-[var(--ui-border-muted)] pt-2.5 text-[11px]">
          <li
            v-for="file in inspectSnapshot.files"
            :key="file.path"
            class="flex items-center justify-between gap-2"
          >
            <span class="truncate font-mono text-highlighted">{{ file.path }}</span>
            <span
              class="shrink-0 font-mono text-[10px]"
              :class="file.ok ? 'text-muted' : 'font-semibold text-rose-600 dark:text-rose-400'"
            >
              {{ file.kind }} · {{ file.size }}
            </span>
          </li>
        </ul>
      </div>

      <!-- 直连存储 -->
      <div
        v-else-if="tab.id === 'storage'"
        class="space-y-2.5 rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3.5 shadow-xs"
      >
        <div class="flex flex-wrap gap-1">
          <button
            v-for="(item, key) in storageDetails"
            :key="key"
            type="button"
            class="cursor-pointer rounded-[var(--ylf-radius-xs)] border px-2 py-1 text-[11px] font-medium transition-colors"
            :class="storageProvider === key
              ? 'border-primary/40 bg-primary/10 text-primary'
              : 'border-[var(--ui-border-muted)] text-muted hover:text-highlighted'"
            @click="storageProvider = key"
          >
            {{ item.label }}
          </button>
        </div>

        <div class="space-y-1.5 rounded-[var(--ylf-radius-xs)] bg-[var(--ui-bg-muted)]/60 p-2.5 text-[11px]">
          <div class="flex items-center justify-between gap-2">
            <span class="text-muted">代码与指针</span>
            <span class="font-mono text-highlighted">Git 仓库</span>
          </div>
          <div class="flex items-center justify-between gap-2">
            <span class="text-muted">大素材直传</span>
            <span class="truncate font-mono text-primary">{{ storageDetails[storageProvider].endpoint }}</span>
          </div>
        </div>
        <p class="text-[11px] leading-relaxed text-muted">
          {{ storageDetails[storageProvider].note }}
        </p>
      </div>

      <!-- 双端原生 -->
      <div
        v-else-if="tab.id === 'desktop'"
        class="space-y-2.5 rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3.5 shadow-xs"
      >
        <div class="inline-flex rounded-[var(--ylf-radius-xs)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg-muted)] p-0.5 text-[11px]">
          <button
            type="button"
            class="cursor-pointer rounded px-2 py-0.5 font-medium transition-colors"
            :class="desktopOs === 'windows' ? 'bg-[var(--ui-bg)] text-highlighted shadow-2xs' : 'text-muted'"
            @click="desktopOs = 'windows'"
          >
            Windows 11 · WinUI 3
          </button>
          <button
            type="button"
            class="cursor-pointer rounded px-2 py-0.5 font-medium transition-colors"
            :class="desktopOs === 'macos' ? 'bg-[var(--ui-bg)] text-highlighted shadow-2xs' : 'text-muted'"
            @click="desktopOs = 'macos'"
          >
            macOS · SwiftUI
          </button>
        </div>

        <div
          v-if="desktopOs === 'windows'"
          class="space-y-1.5 rounded-[var(--ylf-radius-xs)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg-elevated)]/60 p-2.5 text-[11px]"
        >
          <div class="flex items-center justify-between">
            <span class="font-semibold text-highlighted">云匣 YunBox</span>
            <span class="font-mono text-[10px] text-dimmed">Mica · .NET 10</span>
          </div>
          <p class="leading-relaxed text-muted">
            自包含 WinUI 3（免另装运行时），含系统托盘冻结开关、原生推送确认弹窗、存储配置向导与历史拦截回看。
          </p>
        </div>
        <div
          v-else
          class="space-y-1.5 rounded-[var(--ylf-radius-xs)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg-elevated)]/60 p-2.5 text-[11px]"
        >
          <div class="flex items-center justify-between">
            <span class="font-semibold text-highlighted">云匣 YunBox</span>
            <span class="font-mono text-[10px] text-dimmed">Universal · Sparkle</span>
          </div>
          <p class="leading-relaxed text-muted">
            Developer ID 签名并公证，支持 Apple Silicon 与 Intel 双架构、菜单栏冻结控制及 Sparkle 自动更新。
          </p>
        </div>
      </div>

      <!-- CLI & 自动化 -->
      <div
        v-else
        class="space-y-1.5"
      >
        <div
          v-for="item in cliCommands"
          :key="item.key"
          class="flex items-center justify-between gap-2 rounded-[var(--ylf-radius-sm)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] px-2.5 py-1.5"
        >
          <div class="min-w-0">
            <div class="text-[10px] text-dimmed">
              {{ item.label }}
            </div>
            <code class="block truncate font-mono text-[11px] text-highlighted">
              {{ item.cmd }}
            </code>
          </div>
          <button
            type="button"
            class="shrink-0 cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors"
            :class="failedKey === item.key ? 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/10' : 'text-primary hover:bg-primary/10'"
            :aria-label="copiedKey === item.key ? `已复制 ${item.label}` : failedKey === item.key ? `复制失败，请手动复制 ${item.label}` : `复制 ${item.label}`"
            @click="copy(item.cmd, item.key)"
          >
            {{ copiedKey === item.key ? '已复制' : failedKey === item.key ? '失败' : '复制' }}
          </button>
        </div>
      </div>
    </template>
  </AppShowcaseTabs>
</template>

<style scoped>
.showcase-bar {
  background: var(--app-accent, var(--ui-primary));
}

@media (prefers-reduced-motion: reduce) {
  .showcase-bar {
    transition: none;
  }
}
</style>
