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

const saierTabs: ShowcaseTabItem[] = [
  {
    id: 'web',
    label: 'Web 工作台',
    icon: 'i-lucide-globe',
    badge: 'saier.yunle.fun · PixiJS v8 + PWA',
    headline: '零安装即开即画，防丢草稿与云端协作房间',
    summary: '在浏览器内获得瓦片级光栅压感与多图层体验，自动本地防丢落盘，并支持云端共享房间与快速水印。',
    bullets: [
      '勾线、铅笔、马克笔、喷枪与实验性书法引擎，支持防抖与压感曲线',
      'IndexedDB 本地草稿自动防抖 + 云端项目库与账号级笔刷库同步',
      '一键链接云端共享房间直播作画，支持快速水印工作台原地精修',
    ],
  },
  {
    id: 'desktop',
    label: '原生桌面端',
    icon: 'i-lucide-cpu',
    badge: 'Rust + SDL3 + wgpu · 120–240Hz',
    headline: 'SAI2 级低延迟手感 + Procreate 风格纯净延时',
    summary: 'Saier Studio 采用纯 Rust 场景图与 WGSL Compute 着色器，兼顾高速手绘响应、增量工程与一键成片。',
    bullets: [
      'SDL3 原生压感 + SAI2 双模抖动修正（加权平滑与 S-1..S-7 牵引绳）与水彩湿混色',
      'Commit 驱动纯净后台录制，零热路径遮挡，一键导出 30s MP4 / 轨迹 MP4 / PNG',
      'SQLite WAL + zstd 增量 .saier 存盘，原生导入导出多图层 PSD（保留中文图层名）',
    ],
  },
  {
    id: 'ai-mcp',
    label: 'AI 协同 & 3D',
    icon: 'i-lucide-sparkles',
    badge: 'MCP stdio · MVCC 影子分支 · Blender 5.2',
    headline: 'AI 在影子分支作画，绝不抢画师鼠标',
    summary: '开放 11 个标准 MCP 原语供 AI 感知与绘制，所有提案隔离在 MVCC 分支中，经可视化对比后由画师决定去留。',
    bullets: [
      'AI 始终在 proposal/* 影子分支运行，人类的 main 主画布零锁零卡顿',
      '支持半透明叠加与卷帘分屏验收，一键采纳 / 分叉草稿 / 放弃，支持单步 Cmd/Ctrl+Z 撤回',
      '内置纯 Rust 3D 参考引擎，并支持 Blender 5.2 LTS 双向实时桥接同步构图机位',
    ],
  },
  {
    id: 'sdk',
    label: '开源 SDK',
    icon: 'i-lucide-code-2',
    badge: 'MPL-2.0 · @saier/* · npm',
    headline: '可脱离 PixiJS 复用的模块化光栅绘画内核',
    summary: '面向前端与图形开发者提供 Pixi 无关的光栅核心与协议规范，自由组合画板能力、笔迹回放与自定义笔刷。',
    bullets: [
      '@saier/core（光栅引擎）+ @saier/pixi（显示后端）+ @saier/vue（交互组件）',
      '开放 .saier.project.json、saier.stroke-log.v1 与 .saierbrush 交换格式',
      '支持运行时自定义笔刷预设、纸纹贴图以及外部 .myb（MyPaint）笔刷映射',
    ],
  },
]

// ── Tab 1: Mini interactive brush sketchpad ──
type BrushKind = 'pen' | 'watercolor' | 'airbrush'

const brushOptions: Array<{ id: BrushKind, label: string }> = [
  { id: 'pen', label: '勾线' },
  { id: 'watercolor', label: '水彩' },
  { id: 'airbrush', label: '喷枪' },
]

const colorSwatches = [
  { label: '晴空蓝', hex: '#2563eb' },
  { label: '青色', hex: '#06b6d4' },
  { label: '鲜绿', hex: '#22c55e' },
  { label: '珊瑚橙', hex: '#ff6b4a' },
  { label: '桃粉', hex: '#ec4899' },
]

const selectedBrush = ref<BrushKind>('pen')
const selectedColor = ref('#2563eb')
const strokeCount = ref(0)
const miniCanvasRef = shallowRef<HTMLCanvasElement | null>(null)
const isDrawing = shallowRef(false)
let lastPoint: { x: number, y: number } | null = null

const selectedBrushLabel = computed(() =>
  brushOptions.find(item => item.id === selectedBrush.value)?.label ?? '勾线',
)

function get2dContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  if (typeof canvas.getContext !== 'function')
    return null
  try {
    return canvas.getContext('2d')
  }
  catch {
    return null
  }
}

function setupCanvasDpr(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  const ctx = get2dContext(canvas)
  if (!ctx)
    return null
  const logicalWidth = 240
  const logicalHeight = 112
  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1
  const targetWidth = Math.round(logicalWidth * dpr)
  const targetHeight = Math.round(logicalHeight * dpr)
  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth
    canvas.height = targetHeight
    strokeCount.value = 0
  }
  ctx.setTransform(targetWidth / logicalWidth, 0, 0, targetHeight / logicalHeight, 0, 0)
  return ctx
}

function drawSampleStroke() {
  const canvas = miniCanvasRef.value
  if (!canvas)
    return
  const ctx = setupCanvasDpr(canvas)
  if (!ctx)
    return
  ctx.clearRect(0, 0, 240, 112)

  const gradient = ctx.createLinearGradient(22, 74, 214, 34)
  gradient.addColorStop(0, '#2563eb')
  gradient.addColorStop(0.28, '#06b6d4')
  gradient.addColorStop(0.55, '#22c55e')
  gradient.addColorStop(0.8, '#ff6b4a')
  gradient.addColorStop(1, '#ec4899')

  ctx.save()
  ctx.strokeStyle = gradient
  ctx.lineWidth = 4.5
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(22, 74)
  ctx.bezierCurveTo(64, 22, 108, 92, 152, 42)
  ctx.bezierCurveTo(176, 16, 198, 56, 216, 34)
  ctx.stroke()
  ctx.restore()
}

onMounted(() => {
  drawSampleStroke()
})

function getCanvasPoint(event: PointerEvent, canvas: HTMLCanvasElement) {
  const rect = canvas.getBoundingClientRect()
  const scaleX = rect.width > 0 ? 240 / rect.width : 1
  const scaleY = rect.height > 0 ? 112 / rect.height : 1
  return {
    x: (event.clientX - rect.left) * scaleX,
    y: (event.clientY - rect.top) * scaleY,
  }
}

function drawSegment(
  ctx: CanvasRenderingContext2D,
  from: { x: number, y: number },
  to: { x: number, y: number },
) {
  ctx.save()
  if (selectedBrush.value === 'airbrush') {
    ctx.fillStyle = selectedColor.value
    ctx.globalAlpha = 0.16
    for (let i = 0; i < 6; i += 1) {
      const offsetX = (Math.sin((to.x + i * 17) * 0.7) * 8)
      const offsetY = (Math.cos((to.y + i * 23) * 0.7) * 8)
      ctx.beginPath()
      ctx.arc(to.x + offsetX, to.y + offsetY, 2.2, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  else {
    ctx.strokeStyle = selectedColor.value
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = selectedBrush.value === 'watercolor' ? 8 : 3
    ctx.globalAlpha = selectedBrush.value === 'watercolor' ? 0.34 : 0.95
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.lineTo(to.x, to.y)
    ctx.stroke()
  }
  ctx.restore()
}

function handleCanvasPointerDown(event: PointerEvent) {
  const canvas = miniCanvasRef.value
  if (!canvas)
    return
  const ctx = setupCanvasDpr(canvas)
  if (!ctx)
    return
  if (strokeCount.value === 0)
    ctx.clearRect(0, 0, 240, 112)

  isDrawing.value = true
  const pt = getCanvasPoint(event, canvas)
  lastPoint = pt
  drawSegment(ctx, pt, pt)
  strokeCount.value += 1
  canvas.setPointerCapture?.(event.pointerId)
}

function handleCanvasPointerMove(event: PointerEvent) {
  if (!isDrawing.value || !lastPoint)
    return
  const canvas = miniCanvasRef.value
  if (!canvas)
    return
  const ctx = get2dContext(canvas)
  if (!ctx)
    return
  const pt = getCanvasPoint(event, canvas)
  drawSegment(ctx, lastPoint, pt)
  lastPoint = pt
}

function handleCanvasPointerUp(event: PointerEvent) {
  if (!isDrawing.value)
    return
  isDrawing.value = false
  lastPoint = null
  miniCanvasRef.value?.releasePointerCapture?.(event.pointerId)
}

function clearMiniCanvas() {
  strokeCount.value = 0
  drawSampleStroke()
}

// ── Tab 2: Pure-Canvas Timelapse preview ──
const timelapseProgress = ref(75)
const timelapseStages = [
  { label: '线稿', value: 25 },
  { label: '铺色', value: 50 },
  { label: '光影', value: 75 },
  { label: '成图', value: 100 },
]

// ── Tab 3: MVCC Shadow Branch Proposal Reviewer ──
type AiBranchState = 'pending' | 'accepted' | 'forked' | 'rejected'

const aiSplitPercent = ref(55)
const aiBranchState = ref<AiBranchState>('pending')

const aiBranchStatusLabel = computed(() => {
  switch (aiBranchState.value) {
    case 'accepted':
      return '已采纳至 main · Cmd+Z 可单步撤回'
    case 'forked':
      return '已分叉为 AiDraft 图层'
    case 'rejected':
      return '已丢弃提案 · main 零污染'
    default:
      return 'proposal/ai-shading 待验收'
  }
})

// ── Copyable CLI snippets ──
const MCP_COMMAND = 'saier-studio mcp-stdio'
const SDK_COMMAND = 'pnpm add saier'
const { copiedKey: copiedTarget, failedKey: failedTarget, copy: copyCommand } = useCopyFeedback<'mcp' | 'sdk'>()
</script>

<template>
  <AppShowcaseTabs
    section-id="saier-showcase"
    title="双端与 AI 协同体验"
    :subtitle="landing.eyebrowTag || `${appName} 双端工作台`"
    tablist-label="切换云绘能力预览"
    :tabs="saierTabs"
    stage-width="17.5rem"
  >
    <template #stage="{ tab }">
      <!-- Tab 1: Web 迷你互动试画板 -->
      <div
        v-if="tab.id === 'web'"
        class="rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3 shadow-xs"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1">
            <button
              v-for="brush in brushOptions"
              :key="brush.id"
              type="button"
              data-testid="saier-brush-btn"
              :aria-pressed="selectedBrush === brush.id"
              class="cursor-pointer rounded px-2 py-0.5 text-[11px] font-medium transition-colors"
              :class="selectedBrush === brush.id
                ? 'bg-primary text-white'
                : 'bg-[var(--ui-bg-muted)] text-muted hover:text-highlighted'"
              @click="selectedBrush = brush.id"
            >
              {{ brush.label }}
            </button>
          </div>
          <button
            type="button"
            data-testid="saier-canvas-clear"
            class="cursor-pointer rounded px-1.5 py-0.5 text-[11px] text-dimmed transition-colors hover:bg-[var(--ui-bg-muted)] hover:text-highlighted"
            @click="clearMiniCanvas"
          >
            重置
          </button>
        </div>

        <div class="saier-sketchpad mt-2 overflow-hidden rounded-[var(--ylf-radius-sm)] border border-[var(--ui-border-muted)]">
          <canvas
            ref="miniCanvasRef"
            data-testid="saier-mini-canvas"
            aria-label="云绘迷你试画板"
            class="block h-28 w-full cursor-crosshair touch-none"
            @pointerdown="handleCanvasPointerDown"
            @pointermove="handleCanvasPointerMove"
            @pointerup="handleCanvasPointerUp"
            @pointercancel="handleCanvasPointerUp"
          />
        </div>

        <div class="mt-2.5 flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <button
              v-for="swatch in colorSwatches"
              :key="swatch.hex"
              type="button"
              data-testid="saier-color-swatch"
              :aria-label="`选择颜色 ${swatch.label}`"
              :aria-pressed="selectedColor === swatch.hex"
              class="size-4 cursor-pointer rounded-full border transition-transform"
              :class="selectedColor === swatch.hex ? 'scale-115 ring-2 ring-primary ring-offset-1 ring-offset-[var(--ui-bg)] border-transparent' : 'border-black/15 dark:border-white/20'"
              :style="{ backgroundColor: swatch.hex }"
              @click="selectedColor = swatch.hex"
            />
          </div>
          <span class="font-mono text-[10px] text-dimmed">
            {{ selectedBrushLabel }} · {{ strokeCount > 0 ? `${strokeCount} 笔` : '可直接试画' }}
          </span>
        </div>
      </div>

      <!-- Tab 2: 原生桌面端 30s 纯净延时预览 -->
      <div
        v-else-if="tab.id === 'desktop'"
        class="rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3 shadow-xs"
      >
        <div class="flex items-center justify-between gap-2 text-[11px]">
          <span class="font-semibold text-highlighted">纯净画布延时</span>
          <div class="flex items-center gap-1.5 font-mono text-[10px]">
            <span class="rounded bg-[var(--ui-bg-muted)] px-1.5 py-0.5 text-muted">SDL3 · &lt;4ms</span>
            <span class="rounded bg-primary/12 px-1.5 py-0.5 font-medium text-primary">30s MP4</span>
          </div>
        </div>

        <div class="mt-2 overflow-hidden rounded-[var(--ylf-radius-sm)] border border-[var(--ui-border-muted)] bg-zinc-50 p-2 dark:bg-zinc-900/80">
          <svg viewBox="0 0 220 88" class="block h-22 w-full" aria-hidden="true">
            <!-- 底层底色（>= 45%） -->
            <g :opacity="timelapseProgress >= 45 ? 1 : 0.08">
              <circle cx="110" cy="44" r="28" fill="#93c5fd" />
              <path d="M84 56 Q110 74 136 56 L132 76 L88 76 Z" fill="#60a5fa" />
            </g>
            <!-- 光影体积（>= 70%） -->
            <g :opacity="timelapseProgress >= 70 ? 1 : 0">
              <path d="M110 16 A28 28 0 0 1 138 44 A24 24 0 0 1 108 68 Z" fill="#2563eb" opacity="0.4" />
              <circle cx="98" cy="36" r="8" fill="#facc15" opacity="0.5" />
            </g>
            <!-- 高光与彩笔点缀（>= 90%） -->
            <g :opacity="timelapseProgress >= 90 ? 1 : 0">
              <circle cx="96" cy="32" r="3" fill="#ffffff" />
              <path d="M40 62 C64 26, 86 24, 102 30" fill="none" stroke="#ff6b4a" stroke-width="2.5" stroke-linecap="round" />
              <path d="M142 36 C160 28, 174 44, 186 26" fill="none" stroke="#ec4899" stroke-width="2.5" stroke-linecap="round" />
            </g>
            <!-- 线稿（>= 15%） -->
            <g :opacity="timelapseProgress >= 15 ? 1 : 0.15" fill="none" stroke="currentColor" class="text-zinc-800 dark:text-zinc-200" stroke-width="1.8" stroke-linecap="round">
              <circle cx="110" cy="44" r="28" />
              <path d="M98 42 Q102 38 106 42 M116 42 Q120 38 124 42" />
              <path d="M104 52 Q111 57 118 52" />
              <path d="M84 58 Q110 74 136 58" />
            </g>
          </svg>
        </div>

        <div class="mt-2.5 space-y-2">
          <div class="flex items-center gap-2">
            <input
              v-model.number="timelapseProgress"
              data-testid="saier-timelapse-range"
              type="range"
              min="15"
              max="100"
              step="5"
              aria-label="拖动预览延时进度"
              class="h-1.5 flex-1 cursor-pointer accent-[var(--app-accent,var(--ui-primary))]"
            >
            <span class="w-8 text-right font-mono text-[10px] text-dimmed tabular-nums">
              {{ timelapseProgress }}%
            </span>
          </div>
          <div class="grid grid-cols-4 gap-1">
            <button
              v-for="stage in timelapseStages"
              :key="stage.value"
              type="button"
              class="cursor-pointer rounded py-0.5 text-[10px] font-medium transition-colors"
              :class="timelapseProgress >= stage.value && (stage.value === 100 || timelapseProgress < stage.value + 25)
                ? 'bg-primary/15 text-primary'
                : 'bg-[var(--ui-bg-muted)] text-muted hover:text-highlighted'"
              @click="timelapseProgress = stage.value"
            >
              {{ stage.label }}
            </button>
          </div>
        </div>
      </div>

      <!-- Tab 3: AI 协同 MVCC 影子分支验收 -->
      <div
        v-else-if="tab.id === 'ai-mcp'"
        class="space-y-2.5"
      >
        <div class="rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3 shadow-xs">
          <div class="flex items-center justify-between gap-2 text-[10px]">
            <span class="font-mono font-semibold text-highlighted">MVCC 卷帘验收</span>
            <span class="truncate font-mono text-primary">
              {{ aiBranchStatusLabel }}
            </span>
          </div>

          <div class="relative mt-2 h-20 overflow-hidden rounded-[var(--ylf-radius-sm)] border border-[var(--ui-border-muted)] bg-zinc-50 dark:bg-zinc-900/80">
            <!-- 左侧：main 原画布线稿 -->
            <div class="absolute inset-0 flex items-center justify-center">
              <svg viewBox="0 0 200 76" class="h-full w-full" aria-hidden="true">
                <rect x="44" y="14" width="112" height="48" rx="10" fill="none" stroke="currentColor" class="text-zinc-500" stroke-width="1.5" stroke-dasharray="4 3" />
                <path d="M62 50 C82 20, 118 20, 138 50" fill="none" stroke="currentColor" class="text-zinc-800 dark:text-zinc-200" stroke-width="2" stroke-linecap="round" />
              </svg>
            </div>
            <!-- 右侧：proposal/* AI 影子分支铺色层 -->
            <div
              class="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-blue-500/18 via-cyan-500/14 to-pink-500/18"
              :style="{ clipPath: `inset(0 0 0 ${aiSplitPercent}%)` }"
            >
              <svg viewBox="0 0 200 76" class="h-full w-full" aria-hidden="true">
                <rect x="44" y="14" width="112" height="48" rx="10" fill="#3b82f6" fill-opacity="0.22" stroke="#2563eb" stroke-width="1.5" />
                <path d="M62 50 C82 20, 118 20, 138 50 Z" fill="#06b6d4" fill-opacity="0.45" />
              </svg>
            </div>
            <!-- 卷帘分割线 -->
            <div
              class="pointer-events-none absolute inset-y-0 w-0.5 bg-primary"
              :style="{ left: `${aiSplitPercent}%` }"
            />
            <span class="pointer-events-none absolute bottom-1 left-1.5 rounded bg-black/55 px-1 py-0.5 font-mono text-[9px] text-white">
              main
            </span>
            <span class="pointer-events-none absolute right-1.5 bottom-1 rounded bg-primary px-1 py-0.5 font-mono text-[9px] text-white">
              proposal/*
            </span>
          </div>

          <input
            v-model.number="aiSplitPercent"
            data-testid="saier-ai-split"
            type="range"
            min="15"
            max="85"
            aria-label="拖动卷帘对比 main 与 AI 影子分支"
            class="mt-2 h-1.5 w-full cursor-pointer accent-[var(--app-accent,var(--ui-primary))]"
          >

          <div class="mt-2 grid grid-cols-3 gap-1.5">
            <button
              type="button"
              data-testid="saier-ai-action"
              class="cursor-pointer rounded bg-primary/12 px-2 py-1 text-[11px] font-medium text-primary transition-colors hover:bg-primary/20"
              @click="aiBranchState = 'accepted'"
            >
              采纳
            </button>
            <button
              type="button"
              data-testid="saier-ai-action"
              class="cursor-pointer rounded bg-[var(--ui-bg-muted)] px-2 py-1 text-[11px] font-medium text-highlighted transition-colors hover:bg-[var(--ylf-surface-hover)]"
              @click="aiBranchState = 'forked'"
            >
              分叉草稿
            </button>
            <button
              type="button"
              data-testid="saier-ai-action"
              class="cursor-pointer rounded bg-[var(--ui-bg-muted)] px-2 py-1 text-[11px] font-medium text-muted transition-colors hover:text-highlighted"
              @click="aiBranchState = 'rejected'"
            >
              放弃
            </button>
          </div>
        </div>

        <div class="flex items-center justify-between gap-2 rounded-[var(--ylf-radius-sm)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] px-2.5 py-1.5">
          <code class="truncate font-mono text-[11px] text-highlighted">
            {{ MCP_COMMAND }}
          </code>
          <button
            type="button"
            data-testid="saier-copy-mcp"
            class="shrink-0 cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors"
            :class="failedTarget === 'mcp' ? 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/10' : 'text-primary hover:bg-primary/10'"
            :aria-label="copiedTarget === 'mcp' ? '已复制 MCP 命令' : failedTarget === 'mcp' ? '复制失败，请手动复制' : '复制 MCP 命令'"
            @click="copyCommand(MCP_COMMAND, 'mcp')"
          >
            {{ copiedTarget === 'mcp' ? '已复制' : failedTarget === 'mcp' ? '复制失败' : '复制' }}
          </button>
        </div>
      </div>

      <!-- Tab 4: 开源 SDK 分层与安装命令 -->
      <div
        v-else
        class="space-y-2.5"
      >
        <div class="space-y-1.5 rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3 shadow-xs">
          <div class="flex items-center justify-between font-mono text-[10px] text-dimmed">
            <span>PACKAGES &amp; CRATES</span>
            <span>MPL-2.0</span>
          </div>
          <div class="rounded-[var(--ylf-radius-xs)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg-muted)]/60 px-2.5 py-1.5 font-mono text-[11px] text-highlighted">
            saier / @saier/vue
            <span class="block text-[10px] text-muted">开箱画板 + Vue 交互控制层</span>
          </div>
          <div class="rounded-[var(--ylf-radius-xs)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg-muted)]/60 px-2.5 py-1.5 font-mono text-[11px] text-highlighted">
            @saier/pixi
            <span class="block text-[10px] text-muted">PixiJS v8 RenderTexture &amp; Tile 后端</span>
          </div>
          <div class="rounded-[var(--ylf-radius-xs)] border border-primary/30 bg-primary/8 px-2.5 py-1.5 font-mono text-[11px] text-primary">
            @saier/core · crates/saier-*
            <span class="block text-[10px] text-muted">Pixi 无关光栅引擎 + Rust 原生内核</span>
          </div>
        </div>

        <div class="flex items-center justify-between gap-2 rounded-[var(--ylf-radius-sm)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] px-2.5 py-1.5">
          <code class="truncate font-mono text-[11px] text-highlighted">
            {{ SDK_COMMAND }}
          </code>
          <button
            type="button"
            data-testid="saier-copy-sdk"
            class="shrink-0 cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors"
            :class="failedTarget === 'sdk' ? 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/10' : 'text-primary hover:bg-primary/10'"
            :aria-label="copiedTarget === 'sdk' ? '已复制安装命令' : failedTarget === 'sdk' ? '复制失败，请手动复制' : '复制安装命令'"
            @click="copyCommand(SDK_COMMAND, 'sdk')"
          >
            {{ copiedTarget === 'sdk' ? '已复制' : failedTarget === 'sdk' ? '复制失败' : '复制' }}
          </button>
        </div>
      </div>
    </template>
  </AppShowcaseTabs>
</template>

<style scoped>
.saier-sketchpad {
  background-color: #fafafa;
  background-image:
    linear-gradient(45deg, rgb(0 0 0 / 3.5%) 25%, transparent 25%),
    linear-gradient(-45deg, rgb(0 0 0 / 3.5%) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, rgb(0 0 0 / 3.5%) 75%),
    linear-gradient(-45deg, transparent 75%, rgb(0 0 0 / 3.5%) 75%);
  background-size: 12px 12px;
  background-position:
    0 0,
    0 6px,
    6px -6px,
    -6px 0;
}

.dark .saier-sketchpad {
  background-color: #18181b;
  background-image:
    linear-gradient(45deg, rgb(255 255 255 / 4%) 25%, transparent 25%),
    linear-gradient(-45deg, rgb(255 255 255 / 4%) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, rgb(255 255 255 / 4%) 75%),
    linear-gradient(-45deg, transparent 75%, rgb(255 255 255 / 4%) 75%);
}
</style>
