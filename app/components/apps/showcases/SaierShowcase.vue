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
    label: '试画手感',
    icon: 'i-lucide-pen-tool',
    badge: 'saier.yunle.fun · 零安装即开即画',
    headline: '顺滑压感与防抖，打开网页就能起稿',
    summary: '在浏览器里直接感受贴近手绘软件的笔锋与混色质感，自动存稿不怕误关，还能拉朋友进共享画房一起画。',
    bullets: [
      '勾线、铅笔、水彩、喷枪与书法笔刷，支持防抖与压感粗细变化',
      '自动本地保存草稿，登录账号即可跨设备同步工程与个人笔刷库',
      '一键分享链接进入共享画房，实时联机涂鸦或直播演示画法',
    ],
  },
  {
    id: 'timelapse',
    label: '纯净延时',
    icon: 'i-lucide-film',
    badge: '无 UI 遮挡 · 30s 精华成片',
    headline: '后台安静录下每一笔，一键出片自证手绘',
    summary: '不用额外开录屏软件，也不会把工具栏、缩放抖动和弹窗录进去，画完直接导出干净流畅的绘画过程视频。',
    bullets: [
      '桌面端后台记录画布变化，零界面遮挡，一键导出 30 秒精华 MP4',
      '网页端支持笔迹回放，随时复盘起稿、铺色与细化节奏',
      '原生支持多图层 PSD 导入导出（保留中文图层名）与安全增量存盘',
    ],
  },
  {
    id: 'watermark',
    label: '快速水印',
    icon: 'i-lucide-shield-check',
    badge: '原像素保护 · 支持后续自定义水印',
    headline: '发图前一键加水印，把作品保护握在自己手里',
    summary: '将成图拖入画板即可按原像素尺寸进入快速水印模式，实时预览防盗平铺与署名角标，后续还将开放自定义水印素材与预设模板。',
    bullets: [
      '拖入图片直达快速水印工作台，保留原始分辨率、不压缩画质',
      '支持平铺防盗、角标署名与透明度切换，发图展示更安心',
      '后续将支持自定义水印样式、个人签章与多套预设一键复用',
    ],
  },
  {
    id: 'ecosystem',
    label: '桌面与开源',
    icon: 'i-lucide-layers',
    badge: '3D 参考 · @saier/* · MPL-2.0',
    headline: '3D 构图联动与可复用的开源绘画内核',
    summary: '桌面端支持 3D 构图参考与 Blender 5.2 实时同步机位；网页绘画引擎模块化开源，也面向开发者提供可选的开放扩展协议。',
    bullets: [
      '桌面端内置 3D 参考视图，支持与 Blender 5.2 LTS 双向同步构图机位',
      '模块化开源 @saier/core / @saier/pixi / @saier/vue，兼容 .myb 笔刷',
      '提供默认关闭的可选画布扩展协议，隔离草稿层预览、不干扰正常手绘',
    ],
  },
]

// ── Tab 1: Mini interactive brush sketchpad ──
const LOGICAL_WIDTH = 280
const LOGICAL_HEIGHT = 152

type BrushKind = 'pen' | 'watercolor' | 'airbrush'

const brushOptions: Array<{ id: BrushKind, label: string }> = [
  { id: 'pen', label: '勾线' },
  { id: 'watercolor', label: '水彩' },
  { id: 'airbrush', label: '喷枪' },
]

const colorSwatches = [
  { label: '群青蓝', hex: '#2563eb' },
  { label: '松石青', hex: '#0d9488' },
  { label: '琥珀暖', hex: '#f59e0b' },
  { label: '珊瑚红', hex: '#f43f5e' },
  { label: '墨炭黑', hex: '#1e293b' },
]

const selectedBrush = ref<BrushKind>('pen')
const selectedColor = ref('#2563eb')
const stabilizerEnabled = ref(true)
const strokeCount = ref(0)
const miniCanvasRef = shallowRef<HTMLCanvasElement | null>(null)
const isDrawing = shallowRef(false)

interface CanvasPoint {
  x: number
  y: number
  pressure: number
}

let lastPoint: CanvasPoint | null = null
let lastMidPoint: { x: number, y: number } | null = null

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
  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1
  const targetWidth = Math.round(LOGICAL_WIDTH * dpr)
  const targetHeight = Math.round(LOGICAL_HEIGHT * dpr)
  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth
    canvas.height = targetHeight
    strokeCount.value = 0
  }
  ctx.setTransform(targetWidth / LOGICAL_WIDTH, 0, 0, targetHeight / LOGICAL_HEIGHT, 0, 0)
  return ctx
}

function drawSampleStroke() {
  const canvas = miniCanvasRef.value
  if (!canvas)
    return
  const ctx = setupCanvasDpr(canvas)
  if (!ctx)
    return
  ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT)

  // Soft translucent watercolor washes in background
  ctx.save()
  ctx.globalAlpha = 0.2
  ctx.fillStyle = '#0d9488'
  ctx.beginPath()
  ctx.arc(82, 88, 34, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = '#f59e0b'
  ctx.beginPath()
  ctx.arc(166, 62, 28, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = '#f43f5e'
  ctx.beginPath()
  ctx.arc(214, 78, 22, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  // Expressive tapered calligraphy ribbon
  const gradient = ctx.createLinearGradient(28, 108, 246, 44)
  gradient.addColorStop(0, '#1e293b')
  gradient.addColorStop(0.35, '#2563eb')
  gradient.addColorStop(0.7, '#0d9488')
  gradient.addColorStop(1, '#f43f5e')

  ctx.save()
  ctx.strokeStyle = gradient
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  ctx.lineWidth = 5.2
  ctx.beginPath()
  ctx.moveTo(28, 108)
  ctx.bezierCurveTo(72, 34, 122, 126, 174, 58)
  ctx.stroke()

  ctx.lineWidth = 3.2
  ctx.beginPath()
  ctx.moveTo(174, 58)
  ctx.bezierCurveTo(202, 24, 226, 78, 248, 44)
  ctx.stroke()

  // Delicate botanical leaf flourish
  ctx.strokeStyle = '#0d9488'
  ctx.lineWidth = 1.6
  ctx.globalAlpha = 0.85
  ctx.beginPath()
  ctx.moveTo(186, 98)
  ctx.bezierCurveTo(198, 82, 220, 82, 232, 92)
  ctx.bezierCurveTo(218, 106, 198, 108, 186, 98)
  ctx.stroke()
  ctx.restore()
}

onMounted(() => {
  drawSampleStroke()
})

function getCanvasPoint(event: PointerEvent, canvas: HTMLCanvasElement): CanvasPoint {
  const rect = canvas.getBoundingClientRect()
  const scaleX = rect.width > 0 ? LOGICAL_WIDTH / rect.width : 1
  const scaleY = rect.height > 0 ? LOGICAL_HEIGHT / rect.height : 1
  const rawPressure = typeof event.pressure === 'number' && event.pressure > 0 ? event.pressure : 0.5
  return {
    x: (event.clientX - rect.left) * scaleX,
    y: (event.clientY - rect.top) * scaleY,
    pressure: Math.min(1, Math.max(0.2, rawPressure)),
  }
}

function drawSmoothStroke(
  ctx: CanvasRenderingContext2D,
  from: CanvasPoint,
  to: CanvasPoint,
) {
  ctx.save()
  if (selectedBrush.value === 'airbrush') {
    ctx.fillStyle = selectedColor.value
    const steps = 7
    for (let i = 0; i < steps; i += 1) {
      const angle = (to.x * 0.37 + to.y * 0.53 + i * 1.15)
      const radius = 2 + ((i * 3.1) % 8.5)
      const offsetX = Math.cos(angle) * radius
      const offsetY = Math.sin(angle) * radius
      ctx.globalAlpha = 0.08 + (i % 3) * 0.04
      ctx.beginPath()
      ctx.arc(to.x + offsetX, to.y + offsetY, 2.4, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
    return
  }

  const mid = {
    x: (from.x + to.x) / 2,
    y: (from.y + to.y) / 2,
  }
  const start = lastMidPoint ?? from
  const dist = Math.hypot(to.x - from.x, to.y - from.y)

  if (selectedBrush.value === 'watercolor') {
    ctx.strokeStyle = selectedColor.value
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    // Outer translucent wash halo
    ctx.globalAlpha = 0.18
    ctx.lineWidth = 10 + to.pressure * 3
    ctx.beginPath()
    ctx.moveTo(start.x, start.y)
    if (typeof ctx.quadraticCurveTo === 'function')
      ctx.quadraticCurveTo(from.x, from.y, mid.x, mid.y)
    else
      ctx.lineTo(mid.x, mid.y)
    ctx.stroke()

    // Core pigment glaze
    ctx.globalAlpha = 0.28
    ctx.lineWidth = 6.2 + to.pressure * 2
    ctx.beginPath()
    ctx.moveTo(start.x, start.y)
    if (typeof ctx.quadraticCurveTo === 'function')
      ctx.quadraticCurveTo(from.x, from.y, mid.x, mid.y)
    else
      ctx.lineTo(mid.x, mid.y)
    ctx.stroke()
  }
  else {
    const speedFactor = Math.max(0.55, 1.25 - Math.min(dist, 24) / 36)
    ctx.strokeStyle = selectedColor.value
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.globalAlpha = 0.94
    ctx.lineWidth = Math.max(1.6, 2.8 * speedFactor * (0.75 + to.pressure * 0.5))
    ctx.beginPath()
    ctx.moveTo(start.x, start.y)
    if (typeof ctx.quadraticCurveTo === 'function')
      ctx.quadraticCurveTo(from.x, from.y, mid.x, mid.y)
    else
      ctx.lineTo(mid.x, mid.y)
    ctx.stroke()
  }

  lastMidPoint = mid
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
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT)

  isDrawing.value = true
  const pt = getCanvasPoint(event, canvas)
  lastPoint = pt
  lastMidPoint = { x: pt.x, y: pt.y }
  drawSmoothStroke(ctx, pt, pt)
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
  const raw = getCanvasPoint(event, canvas)
  const alpha = stabilizerEnabled.value ? 0.35 : 1
  const smoothed: CanvasPoint = {
    x: lastPoint.x + (raw.x - lastPoint.x) * alpha,
    y: lastPoint.y + (raw.y - lastPoint.y) * alpha,
    pressure: lastPoint.pressure + (raw.pressure - lastPoint.pressure) * 0.5,
  }
  drawSmoothStroke(ctx, lastPoint, smoothed)
  lastPoint = smoothed
}

function handleCanvasPointerUp(event: PointerEvent) {
  if (!isDrawing.value)
    return
  isDrawing.value = false
  lastPoint = null
  lastMidPoint = null
  miniCanvasRef.value?.releasePointerCapture?.(event.pointerId)
}

function clearMiniCanvas() {
  strokeCount.value = 0
  lastPoint = null
  lastMidPoint = null
  drawSampleStroke()
}

// ── Tab 2: Pure-Canvas Timelapse preview ──
const timelapseProgress = ref(75)
const isCleanCapture = ref(true)
const isTimelapsePlaying = ref(false)
let timelapseTimer: ReturnType<typeof setInterval> | undefined

const timelapseStages = [
  { label: '线稿', value: 25 },
  { label: '铺色', value: 50 },
  { label: '光影', value: 75 },
  { label: '成图', value: 100 },
]

function stopTimelapsePlayback() {
  isTimelapsePlaying.value = false
  if (timelapseTimer !== undefined) {
    clearInterval(timelapseTimer)
    timelapseTimer = undefined
  }
}

function toggleTimelapsePlayback() {
  if (isTimelapsePlaying.value) {
    stopTimelapsePlayback()
    return
  }
  if (timelapseProgress.value >= 100)
    timelapseProgress.value = 15
  isTimelapsePlaying.value = true
  timelapseTimer = setInterval(() => {
    if (timelapseProgress.value >= 100)
      timelapseProgress.value = 15
    else
      timelapseProgress.value = Math.min(100, timelapseProgress.value + 5)
  }, 220)
}

function selectTimelapseStage(value: number) {
  stopTimelapsePlayback()
  timelapseProgress.value = value
}

onBeforeUnmount(() => {
  stopTimelapsePlayback()
})

// ── Tab 3: Quick Watermark & Custom Signature Preview ──
type WatermarkPreset = 'tiled' | 'corner' | 'stamp'

const watermarkPresets: Array<{ id: WatermarkPreset, label: string }> = [
  { id: 'tiled', label: '斜向平铺' },
  { id: 'corner', label: '角标署名' },
  { id: 'stamp', label: '居中防盗' },
]

const watermarkSplitPercent = ref(45)
const watermarkPreset = ref<WatermarkPreset>('tiled')
const watermarkText = ref('@云绘原创')

const effectiveWatermarkText = computed(() =>
  watermarkText.value.trim() || '@云绘原创',
)

// ── Tab 4: Copyable SDK snippet ──
const SDK_COMMAND = 'pnpm add saier'
const { copiedKey: copiedTarget, failedKey: failedTarget, copy: copyCommand } = useCopyFeedback<'sdk'>()
</script>

<template>
  <AppShowcaseTabs
    section-id="saier-showcase"
    title="创作体验预览"
    :subtitle="landing.eyebrowTag || `${appName} 双端工作台`"
    tablist-label="切换云绘能力预览"
    :tabs="saierTabs"
    stage-width="20rem"
  >
    <template #stage="{ tab }">
      <!-- Tab 1: 互动试画纸 -->
      <div
        v-if="tab.id === 'web'"
        class="rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3.5 shadow-xs"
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
          <div class="flex items-center gap-1">
            <button
              type="button"
              data-testid="saier-stabilizer-toggle"
              :aria-pressed="stabilizerEnabled"
              class="cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors"
              :class="stabilizerEnabled
                ? 'bg-primary/12 text-primary'
                : 'bg-[var(--ui-bg-muted)] text-muted hover:text-highlighted'"
              @click="stabilizerEnabled = !stabilizerEnabled"
            >
              防抖
            </button>
            <button
              type="button"
              data-testid="saier-canvas-clear"
              class="cursor-pointer rounded px-1.5 py-0.5 text-[11px] text-dimmed transition-colors hover:bg-[var(--ui-bg-muted)] hover:text-highlighted"
              @click="clearMiniCanvas"
            >
              重置
            </button>
          </div>
        </div>

        <div class="saier-sketchpad mt-2.5 overflow-hidden rounded-[var(--ylf-radius-sm)] border border-[var(--ui-border-muted)]">
          <canvas
            ref="miniCanvasRef"
            data-testid="saier-mini-canvas"
            aria-label="云绘迷你试画板"
            class="block h-38 w-full cursor-crosshair touch-none"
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
          <span class="truncate font-mono text-[10px] text-dimmed">
            {{ selectedBrushLabel }} · {{ stabilizerEnabled ? '防抖开' : '原笔迹' }} · {{ strokeCount > 0 ? `${strokeCount} 笔` : '直接在画纸上试画' }}
          </span>
        </div>
      </div>

      <!-- Tab 2: 30s 纯净延时预览 -->
      <div
        v-else-if="tab.id === 'timelapse'"
        class="rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3.5 shadow-xs"
      >
        <div class="flex items-center justify-between gap-2 text-[11px]">
          <span class="font-semibold text-highlighted">纯净画布延时</span>
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="saier-timelapse-clean-toggle"
              :aria-pressed="isCleanCapture"
              class="cursor-pointer rounded px-1.5 py-0.5 font-mono text-[10px] font-medium transition-colors"
              :class="isCleanCapture
                ? 'bg-primary/12 text-primary'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'"
              @click="isCleanCapture = !isCleanCapture"
            >
              {{ isCleanCapture ? '纯净画布' : '含 UI 录屏' }}
            </button>
            <button
              type="button"
              data-testid="saier-timelapse-play"
              :aria-label="isTimelapsePlaying ? '暂停过程回放' : '播放过程回放'"
              class="inline-flex cursor-pointer items-center gap-1 rounded bg-[var(--ui-bg-muted)] px-1.5 py-0.5 text-[10px] font-medium text-highlighted transition-colors hover:bg-[var(--ylf-surface-hover)]"
              @click="toggleTimelapsePlayback"
            >
              <Icon :name="isTimelapsePlaying ? 'i-lucide-pause' : 'i-lucide-play'" class="size-3" aria-hidden="true" />
              <span>{{ isTimelapsePlaying ? '暂停' : '播放' }}</span>
            </button>
          </div>
        </div>

        <div class="relative mt-2.5 overflow-hidden rounded-[var(--ylf-radius-sm)] border border-[var(--ui-border-muted)] bg-slate-950/95">
          <svg viewBox="0 0 280 128" class="block h-32 w-full" aria-hidden="true">
            <defs>
              <linearGradient id="saier-sky-wash" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#1e1b4b" />
                <stop offset="65%" stop-color="#4338ca" />
                <stop offset="100%" stop-color="#fb7185" stop-opacity="0.72" />
              </linearGradient>
              <linearGradient id="saier-lake-wash" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#312e81" />
                <stop offset="100%" stop-color="#0f172a" />
              </linearGradient>
              <radialGradient id="saier-lantern-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="#fde68a" stop-opacity="0.9" />
                <stop offset="50%" stop-color="#f59e0b" stop-opacity="0.35" />
                <stop offset="100%" stop-color="#f59e0b" stop-opacity="0" />
              </radialGradient>
            </defs>

            <!-- 铺色层（>= 45%） -->
            <g :opacity="timelapseProgress >= 45 ? 1 : 0.08">
              <rect x="0" y="0" width="280" height="86" fill="url(#saier-sky-wash)" />
              <rect x="0" y="86" width="280" height="42" fill="url(#saier-lake-wash)" />
              <path d="M0 86 L58 44 L108 72 L168 34 L232 76 L280 54 L280 86 Z" fill="#312e81" />
              <path d="M0 86 L42 62 L92 80 L146 58 L204 86 Z" fill="#1e1b4b" />
              <circle cx="218" cy="30" r="13" fill="#fef3c7" />
              <circle cx="223" cy="28" r="11" fill="#2e2a72" />
            </g>

            <!-- 光影与倒影层（>= 70%） -->
            <g :opacity="timelapseProgress >= 70 ? 1 : 0">
              <path d="M168 34 L196 64 L172 68 L154 52 Z" fill="#a5b4fc" opacity="0.28" />
              <path d="M58 44 L76 62 L52 66 Z" fill="#fda4af" opacity="0.24" />
              <circle cx="88" cy="74" r="22" fill="url(#saier-lantern-glow)" />
              <ellipse cx="88" cy="98" rx="18" ry="4" fill="#fbbf24" opacity="0.35" />
              <ellipse cx="218" cy="100" rx="14" ry="2.5" fill="#fde68a" opacity="0.3" />
            </g>

            <!-- 成图点缀层（>= 90%） -->
            <g :opacity="timelapseProgress >= 90 ? 1 : 0">
              <circle cx="48" cy="22" r="1.3" fill="#fef9c3" />
              <circle cx="116" cy="18" r="1.1" fill="#e0e7ff" />
              <circle cx="144" cy="28" r="1.5" fill="#fef9c3" />
              <circle cx="252" cy="20" r="1.2" fill="#e0e7ff" />
              <circle cx="64" cy="64" r="1.6" fill="#fde047" />
              <circle cx="108" cy="60" r="1.4" fill="#fde047" />
              <circle cx="122" cy="70" r="1.1" fill="#fed7aa" />
            </g>

            <!-- 线稿层（>= 15%） -->
            <g
              :opacity="timelapseProgress >= 15 ? 1 : 0.18"
              fill="none"
              stroke="#e2e8f0"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M0 86 L58 44 L108 72 L168 34 L232 76 L280 54" stroke-width="1.2" opacity="0.7" />
              <path d="M14 86 L42 62 L92 80 L146 58 L204 86" stroke-width="1.3" opacity="0.8" />
              <line x1="0" y1="86" x2="280" y2="86" stroke-width="1.1" opacity="0.65" />
              <!-- 湖畔灯笼与小舟线稿 -->
              <line x1="88" y1="62" x2="88" y2="86" stroke-width="1.4" />
              <rect x="83" y="69" width="10" height="9" rx="2.5" stroke-width="1.3" fill="#fde68a" :fill-opacity="timelapseProgress >= 45 ? 0.85 : 0" />
              <path d="M132 95 Q150 99 170 95" stroke-width="1.2" opacity="0.7" />
              <path d="M74 106 Q88 109 102 106" stroke-width="1" opacity="0.5" />
            </g>
          </svg>

          <!-- 对比开关：模拟含 UI 录屏时叠加半透明工具栏遮挡 -->
          <div
            v-if="!isCleanCapture"
            class="pointer-events-none absolute inset-0 flex flex-col justify-between p-1.5"
            aria-hidden="true"
          >
            <div class="flex items-center justify-between rounded bg-black/65 px-2 py-0.5 font-mono text-[9px] text-white/85 backdrop-blur-xs">
              <span>笔刷 12px · 抖动 S-3</span>
              <span>125%</span>
            </div>
            <div class="flex items-end justify-between">
              <div class="space-y-1 rounded bg-black/60 p-1 text-[8px] text-white/75">
                <div class="h-1.5 w-5 rounded bg-white/40" />
                <div class="h-1.5 w-4 rounded bg-white/25" />
              </div>
              <div class="rounded bg-black/60 px-1.5 py-0.5 font-mono text-[8px] text-white/75">
                图层 4 / 线稿
              </div>
            </div>
          </div>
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
              @input="stopTimelapsePlayback"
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
              @click="selectTimelapseStage(stage.value)"
            >
              {{ stage.label }}
            </button>
          </div>
        </div>
      </div>

      <!-- Tab 3: 快速水印与自定义署名预览 -->
      <div
        v-else-if="tab.id === 'watermark'"
        class="rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3.5 shadow-xs"
      >
        <div class="flex items-center justify-between gap-2 text-[11px]">
          <span class="font-semibold text-highlighted">快速水印预览</span>
          <span class="rounded bg-primary/12 px-1.5 py-0.5 font-mono text-[10px] font-medium text-primary">
            原像素保护 · 自定义水印规划中
          </span>
        </div>

        <div class="relative mt-2.5 h-28 overflow-hidden rounded-[var(--ylf-radius-sm)] border border-[var(--ui-border-muted)] bg-sky-50 dark:bg-slate-900">
          <!-- 底层：原图插画 -->
          <svg viewBox="0 0 280 112" class="absolute inset-0 h-full w-full" aria-hidden="true">
            <defs>
              <linearGradient id="saier-wm-bg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#e0f2fe" />
                <stop offset="55%" stop-color="#ede9fe" />
                <stop offset="100%" stop-color="#fce7f3" />
              </linearGradient>
            </defs>
            <rect x="0" y="0" width="280" height="112" fill="url(#saier-wm-bg)" />
            <circle cx="72" cy="40" r="24" fill="#fde68a" opacity="0.8" />
            <path d="M0 112 Q74 62 148 92 T280 78 L280 112 Z" fill="#93c5fd" opacity="0.65" />
            <path d="M0 112 Q95 76 196 102 T280 94 L280 112 Z" fill="#6366f1" opacity="0.35" />
            <path d="M186 84 C190 54, 212 36, 232 34 C224 58, 206 76, 186 84 Z" fill="#0d9488" opacity="0.7" />
            <path d="M178 86 C164 66, 152 54, 138 52 C148 70, 162 82, 178 86 Z" fill="#14b8a6" opacity="0.6" />
          </svg>

          <!-- 右侧：水印保护层 -->
          <div
            class="absolute inset-0 overflow-hidden"
            :style="{ clipPath: `inset(0 0 0 ${watermarkSplitPercent}%)` }"
          >
            <div class="relative h-full w-full">
              <!-- 斜向平铺 -->
              <div
                v-if="watermarkPreset === 'tiled'"
                class="pointer-events-none absolute -inset-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-5 -rotate-18 opacity-70"
              >
                <span
                  v-for="idx in 9"
                  :key="idx"
                  class="font-mono text-[11px] font-semibold tracking-wide text-slate-900/55 select-none"
                >
                  {{ effectiveWatermarkText }}
                </span>
              </div>

              <!-- 角标署名 -->
              <div
                v-else-if="watermarkPreset === 'corner'"
                class="pointer-events-none absolute right-2.5 bottom-6 rounded-full border border-white/60 bg-slate-900/55 px-2.5 py-0.5 font-mono text-[10px] font-medium text-white backdrop-blur-xs"
              >
                © {{ effectiveWatermarkText }}
              </div>

              <!-- 居中防盗 -->
              <div
                v-else
                class="pointer-events-none absolute inset-0 flex items-center justify-center"
              >
                <div class="rounded-md border border-slate-900/35 bg-white/55 px-3 py-1 text-center backdrop-blur-xs">
                  <div class="font-mono text-[11px] font-semibold text-slate-900">
                    {{ effectiveWatermarkText }}
                  </div>
                  <div class="text-[9px] text-slate-700">
                    禁止商用与喂图
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 卷帘分割线 -->
          <div
            class="pointer-events-none absolute inset-y-0 w-0.5 bg-primary shadow-xs"
            :style="{ left: `${watermarkSplitPercent}%` }"
          />
          <span class="pointer-events-none absolute bottom-1.5 left-1.5 rounded bg-black/55 px-1.5 py-0.5 font-mono text-[9px] text-white">
            原图
          </span>
          <span class="pointer-events-none absolute right-1.5 bottom-1.5 rounded bg-primary px-1.5 py-0.5 font-mono text-[9px] text-white">
            加水印
          </span>
        </div>

        <input
          v-model.number="watermarkSplitPercent"
          data-testid="saier-watermark-split"
          type="range"
          min="15"
          max="85"
          aria-label="拖动卷帘对比原图与水印效果"
          class="mt-2.5 h-1.5 w-full cursor-pointer accent-[var(--app-accent,var(--ui-primary))]"
        >

        <div class="mt-2 grid grid-cols-3 gap-1.5">
          <button
            v-for="preset in watermarkPresets"
            :key="preset.id"
            type="button"
            data-testid="saier-watermark-preset"
            :aria-pressed="watermarkPreset === preset.id"
            class="cursor-pointer rounded px-2 py-1 text-[11px] font-medium transition-colors"
            :class="watermarkPreset === preset.id
              ? 'bg-primary/14 text-primary'
              : 'bg-[var(--ui-bg-muted)] text-muted hover:text-highlighted'"
            @click="watermarkPreset = preset.id"
          >
            {{ preset.label }}
          </button>
        </div>

        <div class="mt-2 space-y-1">
          <input
            v-model="watermarkText"
            data-testid="saier-watermark-text"
            type="text"
            maxlength="24"
            placeholder="输入你的署名试试…"
            aria-label="自定义测试水印署名"
            class="w-full rounded-[var(--ylf-radius-sm)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg-muted)]/60 px-2.5 py-1 text-xs text-highlighted placeholder:text-dimmed focus:border-primary focus:outline-none"
          >
          <p class="text-[10px] text-dimmed">
            试改署名 · 后续支持上传自定义水印图与模板
          </p>
        </div>
      </div>

      <!-- Tab 4: 原生桌面端 3D 参考与开源内核 -->
      <div
        v-else
        class="space-y-2.5"
      >
        <div class="space-y-1.5 rounded-[var(--ylf-radius)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg)] p-3.5 shadow-xs">
          <div class="flex items-center justify-between gap-2 font-mono text-[10px] text-dimmed">
            <span>ECOSYSTEM · MPL-2.0</span>
            <span class="rounded bg-[var(--ui-bg-muted)] px-1.5 py-0.5 text-[10px] text-muted">
              默认纯手绘 · 扩展协议可选
            </span>
          </div>
          <div class="rounded-[var(--ylf-radius-xs)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg-muted)]/60 px-2.5 py-1.5 font-mono text-[11px] text-highlighted">
            Saier Studio 原生桌面端 &amp; 3D 参考
            <span class="block font-sans text-[10px] text-muted">低延迟压感 · 30s 延时 · Blender 5.2 构图联动</span>
          </div>
          <div class="rounded-[var(--ylf-radius-xs)] border border-[var(--ui-border-muted)] bg-[var(--ui-bg-muted)]/60 px-2.5 py-1.5 font-mono text-[11px] text-highlighted">
            saier · @saier/vue · @saier/pixi
            <span class="block font-sans text-[10px] text-muted">开箱即用的网页画板运行时与显示层</span>
          </div>
          <div class="rounded-[var(--ylf-radius-xs)] border border-primary/30 bg-primary/8 px-2.5 py-1.5 font-mono text-[11px] text-primary">
            @saier/core · 开源光栅引擎
            <span class="block font-sans text-[10px] text-muted">支持 .myb 笔刷与可选开放扩展接口</span>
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
  background-color: #fcfbf9;
  background-image: radial-gradient(rgb(15 23 42 / 7%) 1px, transparent 1px);
  background-size: 14px 14px;
}

.dark .saier-sketchpad {
  background-color: #18181b;
  background-image: radial-gradient(rgb(255 255 255 / 7%) 1px, transparent 1px);
}
</style>
