<script setup lang="ts">
import type { CloudEffect } from '~/types/cloud-achievements'
import YlfCuteCloud from '@yunlefun/vue/components/YlfCuteCloud.vue'
import AchievementCloud from '~/components/achievements/AchievementCloud.vue'
import CloudAchievementSky from '~/components/achievements/CloudAchievementSky.vue'
import { useSkyParallax } from '~/composables/useSkyParallax'

/**
 * 晴空 Hero —— 圆角晴空背景区块（天空 + 文案侧压暗 + 可戳的云 + 内容层）。
 *
 * 会员权益页、个人中心、设置等页面的统一头图。内容通过默认插槽传入，
 * 自行控制内边距与栅格；组件负责晴空背景、scrim、云朵、圆角与层叠。
 * 自动跟随站点明暗模式（浅色白日 / 深色黄昏）。
 *
 * 云朵是扁平的卡通小云（YlfCuteCloud），画在压暗层之上保持干净；它们只响应指针：
 * 悬停时眯眼笑，戳一下会 Q 弹、说句话、下一阵彩色小雨，每第三下挂出一道彩虹；每一下都记进云朵收藏。
 * 键盘焦点只落在插槽里的控件上。
 */
const props = withDefaults(defineProps<{
  /** 是否在文案侧叠加压暗层（白字 hero 建议开启） */
  scrim?: boolean
  /** 云量：大头图用 full，窄横幅用 mini */
  clouds?: 'full' | 'mini' | 'none'
  /** Optional profile-owner cosmetic; other hero surfaces keep the default sky. */
  cloudEffect?: CloudEffect | null
}>(), {
  scrim: true,
  clouds: 'full',
})

interface HeroCloud {
  name: string
  shape: 'round' | 'long' | 'small'
  /** 视差深度：越靠前，随鼠标移动越多 */
  depth: number
  /** 远处的云更淡 */
  opacity: number
  face?: boolean
}

const LAYOUTS: Record<'full' | 'mini' | 'none', HeroCloud[]> = {
  full: [
    { name: 'far', shape: 'small', depth: 0.25, opacity: 0.8 },
    { name: 'bank', shape: 'long', depth: 0.55, opacity: 0.9 },
    { name: 'billow', shape: 'round', depth: 0.8, opacity: 1, face: true },
    { name: 'puff', shape: 'round', depth: 1.1, opacity: 1, face: true },
  ],
  mini: [
    { name: 'far', shape: 'small', depth: 0.25, opacity: 0.8 },
    { name: 'bank', shape: 'long', depth: 0.55, opacity: 0.85 },
    { name: 'puff', shape: 'round', depth: 1, opacity: 1, face: true },
  ],
  none: [],
}

const cloudList = computed(() => LAYOUTS[props.clouds])

const root = shallowRef<HTMLElement | null>(null)
const { isVisible } = useSkyParallax(root)

const reducedMotion = usePreferredReducedMotion()
const { collect } = useCloudCollection()

const POKE_LINES = [
  '软的，真的是软的。',
  '嘿，好痒～',
  '再戳要下雨啦！',
  '送你一道彩虹 🌈',
  '云朵也需要休息的…',
]
const RAIN_COLORS = [
  'var(--ylf-palette-blue)',
  'var(--ylf-palette-cyan)',
  'var(--ylf-palette-green)',
  'var(--ylf-palette-sun)',
  'var(--ylf-palette-coral)',
  'var(--ylf-palette-pink)',
]

interface Drop { id: number, x: number, y: number, fall: number, delay: number, color: string }
interface Rainbow { id: number, x: number, y: number, size: number }
interface Bubble { id: number, x: number, y: number, text: string }

const squished = shallowRef<string | null>(null)
const hovered = shallowRef<string | null>(null)
const drops = shallowRef<Drop[]>([])
const rainbows = shallowRef<Rainbow[]>([])
const bubble = shallowRef<Bubble | null>(null)
let pokes = 0
let seed = 0
const timers = new Set<ReturnType<typeof setTimeout>>()

function later(fn: () => void, ms: number) {
  const timer = setTimeout(() => {
    timers.delete(timer)
    fn()
  }, ms)
  timers.add(timer)
}

onBeforeUnmount(() => {
  timers.forEach(clearTimeout)
  timers.clear()
})

function poke(cloud: HeroCloud, event: MouseEvent) {
  pokes++
  collect()
  squished.value = null
  requestAnimationFrame(() => {
    squished.value = cloud.name
  })

  const box = root.value?.getBoundingClientRect()
  const art = (event.currentTarget as HTMLElement).getBoundingClientRect()
  if (!box)
    return

  const centerX = art.left - box.left + art.width / 2
  const bottom = art.top - box.top + art.height * 0.8

  // 有小脸的云会说话
  if (cloud.face) {
    const text = POKE_LINES[(pokes - 1) % POKE_LINES.length]!
    const id = ++seed
    // 气泡按字数估算半宽，夹在横幅内，靠边的云也不会把话说到框外
    const half = text.length * 6.5 + 14
    const x = Math.min(Math.max(centerX, half + 8), box.width - half - 8)
    bubble.value = { id, x, y: Math.max(art.top - box.top + art.height * 0.3, 40), text }
    later(() => {
      if (bubble.value?.id === id)
        bubble.value = null
    }, 1800)
  }

  if (reducedMotion.value === 'reduce')
    return

  // 雨滴从云底中段落下
  const left = art.left - box.left + art.width * 0.24
  const span = art.width * 0.52
  const batch = Array.from({ length: 8 }, (_, index): Drop => ({
    id: ++seed,
    x: left + (span * (index + Math.random() * 0.6)) / 8,
    y: bottom,
    fall: 50 + Math.random() * 50,
    delay: Math.round(Math.random() * 240),
    color: RAIN_COLORS[index % RAIN_COLORS.length]!,
  }))
  drops.value = [...drops.value, ...batch]
  const ids = new Set(batch.map(drop => drop.id))
  later(() => {
    drops.value = drops.value.filter(drop => !ids.has(drop.id))
  }, 1300)

  if (pokes % 3 === 0) {
    const rainbow = { id: ++seed, x: centerX, y: bottom, size: art.width * 0.85 }
    rainbows.value = [...rainbows.value, rainbow]
    later(() => {
      rainbows.value = rainbows.value.filter(item => item.id !== rainbow.id)
    }, 2400)
  }
}
</script>

<template>
  <section
    ref="root"
    class="ylf-sky-hero relative isolate overflow-hidden rounded-[var(--ylf-radius-xl)]"
    :class="{ 'is-paused': !isVisible }"
    :data-clouds="clouds"
    :data-cloud-effect="cloudEffect || undefined"
    data-vt="page-header"
  >
    <SkyScene :sun="false" clouds="none" class="pointer-events-none" />
    <CloudAchievementSky v-if="cloudEffect" :effect="cloudEffect" />
    <span class="ylf-sky-hero__stars pointer-events-none" aria-hidden="true" />
    <div v-if="scrim" class="ylf-sky-hero__scrim pointer-events-none absolute inset-0 z-[1]" />

    <!-- 可戳的云：位于压暗层之上、内容之下 -->
    <span
      v-for="cloud in cloudList"
      :key="cloud.name"
      class="ylf-sky-hero__cloud"
      :class="`ylf-sky-hero__cloud--${cloud.name}`"
      :style="{ '--depth': cloud.depth, 'opacity': cloud.opacity }"
      aria-hidden="true"
    >
      <span class="ylf-sky-hero__drift">
        <span
          class="ylf-sky-hero__target"
          @click="poke(cloud, $event)"
          @pointerenter="hovered = cloud.name"
          @pointerleave="hovered = null"
        />
        <AchievementCloud
          v-if="cloud.face && cloudEffect"
          :effect="cloudEffect"
          :active="squished === cloud.name"
          class="ylf-sky-hero__art ylf-sky-hero__achievement"
        />
        <YlfCuteCloud
          v-else
          :shape="cloud.shape"
          :face="false"
          :mood="squished === cloud.name || hovered === cloud.name ? 'happy' : 'calm'"
          class="ylf-sky-hero__art"
          :class="{ 'ylf-squish': squished === cloud.name }"
          @animationend.self="squished = null"
        />
      </span>
    </span>

    <span
      v-for="rainbow in rainbows"
      :key="rainbow.id"
      class="ylf-sky-hero__rainbow"
      :style="{ left: `${rainbow.x}px`, top: `${rainbow.y}px`, width: `${rainbow.size}px` }"
      aria-hidden="true"
    />
    <span
      v-for="drop in drops"
      :key="drop.id"
      class="ylf-sky-hero__drop"
      :style="{
        'left': `${drop.x}px`,
        'top': `${drop.y}px`,
        '--fall': `${drop.fall}px`,
        '--drop': drop.color,
        'animationDelay': `${drop.delay}ms`,
      }"
      aria-hidden="true"
    />
    <Transition name="ylf-sky-hero-bubble">
      <span
        v-if="bubble"
        :key="bubble.id"
        class="ylf-sky-hero__bubble"
        :style="{ left: `${bubble.x}px`, top: `${bubble.y}px` }"
        aria-hidden="true"
      >{{ bubble.text }}</span>
    </Transition>

    <div class="ylf-sky-hero__content relative z-[3]">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.ylf-sky-hero {
  box-shadow: var(--ylf-paper-panel-shadow);
  container-type: inline-size;
}

.ylf-sky-hero.is-paused .ylf-sky-hero__drift,
.ylf-sky-hero.is-paused .ylf-sky-hero__stars,
.ylf-sky-hero.is-paused :deep(.ylf-skyscene *),
.ylf-sky-hero.is-paused :deep(.achievement-sky *),
.ylf-sky-hero.is-paused :deep(.ylf-sky-hero__cloud *) {
  animation-play-state: paused !important;
}

.ylf-sky-hero__scrim {
  background: linear-gradient(
    102deg,
    rgba(8, 32, 74, 0.5) 0%,
    rgba(8, 32, 74, 0.28) 40%,
    rgba(8, 32, 74, 0.07) 66%,
    transparent 84%
  );
}

/* 黄昏时分（深色模式）与入夜后的几颗星，缓慢呼吸。 */
.ylf-sky-hero__stars {
  position: absolute;
  z-index: 0;
  inset: 0 0 50%;
  opacity: 0;
  background:
    radial-gradient(1.5px 1.5px at 22% 24%, #fff4e8, transparent),
    radial-gradient(1px 1px at 36% 12%, #fff4e8, transparent),
    radial-gradient(1.5px 1.5px at 61% 18%, #fff4e8, transparent),
    radial-gradient(1px 1px at 74% 36%, #fff4e8, transparent),
    radial-gradient(1px 1px at 86% 14%, #fff4e8, transparent),
    radial-gradient(1.5px 1.5px at 48% 40%, #fff4e8, transparent);
}

.dark .ylf-sky-hero__stars,
:root[data-sky-phase='night'] .ylf-sky-hero__stars {
  animation: ylf-sky-hero-twinkle 4.8s ease-in-out infinite;
  opacity: 0.85;
}

@keyframes ylf-sky-hero-twinkle {
  50% {
    opacity: 0.4;
  }
}

/* 内容层只让真正的控件接收指针，空白处的点击穿透到下面的云。 */
.ylf-sky-hero__content {
  pointer-events: none;
}

/* 标题和正文同样接收指针，昵称、用户名等文字可以选中复制 */
.ylf-sky-hero__content
  :deep(
    :is(a, button, input, select, textarea, label, h1, h2, h3, p, [role='button'], [tabindex], [data-hero-interactive])
  ) {
  pointer-events: auto;
}

/* ---- clouds ---- */
.ylf-sky-hero__cloud {
  position: absolute;
  z-index: 2;
  translate: calc(var(--px, 0) * var(--depth) * 16px) calc(var(--py, 0) * var(--depth) * 8px);
  transition: translate 1000ms var(--ylf-ease-standard);
}

.ylf-sky-hero__drift {
  position: relative;
  display: block;
  animation: ylf-sky-hero-drift calc(10s + var(--depth) * 4s) ease-in-out infinite alternate;
}

.ylf-sky-hero__target {
  position: absolute;
  z-index: 1;
  inset: 12% 8% 6%;
  border-radius: 48%;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.ylf-sky-hero__art {
  transform-origin: 50% 85%;
  filter: drop-shadow(-3px 5px 0 color-mix(in srgb, var(--ylf-paper-shadow-color) 32%, transparent));
  transition: translate var(--ylf-duration-slow) var(--ylf-ease-spring);
}

.ylf-sky-hero__art.ylf-sky-hero__achievement {
  display: block;
  height: auto;
  min-height: 0;
  aspect-ratio: 1.45;
}

.dark .ylf-sky-hero__art {
  filter: drop-shadow(-3px 5px 0 color-mix(in srgb, var(--ylf-paper-shadow-color) 52%, transparent));
}

.ylf-sky-hero__drift:has(.ylf-sky-hero__target:hover) .ylf-sky-hero__art {
  translate: 0 -4px;
}

/* full：个人中心大头图 */
.ylf-sky-hero__cloud--far {
  top: 8%;
  left: 42%;
  width: clamp(70px, 12%, 104px);
}

/* 云堤只从底边探出圆顶，避开左下角的白字文案 */
[data-clouds='full'] .ylf-sky-hero__cloud--bank {
  --w: clamp(200px, 34cqw, 300px);

  /* 云堤高约为宽的 0.376，只露出顶部约 36px */
  bottom: calc(var(--w) * -0.376 + 2.25rem);
  left: -6%;
  width: var(--w);
}

[data-clouds='full'] .ylf-sky-hero__cloud--billow {
  top: 3%;
  right: 24%;
  width: clamp(110px, 18%, 150px);
}

[data-clouds='full'] .ylf-sky-hero__cloud--puff {
  top: 30%;
  right: -2%;
  width: clamp(90px, 15%, 124px);
}

/* mini：设置与个人中心等页面的云朵排布，给标题和右上角操作让出留白 */
[data-clouds='mini'] .ylf-sky-hero__cloud--far {
  top: 12%;
  left: 42%;
  width: clamp(60px, 10%, 88px);
}

[data-clouds='mini'] .ylf-sky-hero__cloud--bank {
  right: 16%;
  bottom: -30%;
  width: clamp(160px, 28%, 230px);
}

[data-clouds='mini'] .ylf-sky-hero__cloud--puff {
  top: 16%;
  right: 26%;
  width: clamp(80px, 13%, 104px);
}

/* ---- rain / rainbow / bubble ---- */
.ylf-sky-hero__drop {
  position: absolute;
  z-index: 2;
  width: 6px;
  height: 10px;
  margin-left: -3px;
  border-radius: 50% 50% 50% 50% / 62% 62% 38% 38%;
  background: var(--drop);
  opacity: 0;
  pointer-events: none;
  animation: ylf-sky-hero-rain 900ms cubic-bezier(0.5, 0, 0.9, 0.6) backwards;
}

.ylf-sky-hero__rainbow {
  position: absolute;
  z-index: 1;
  aspect-ratio: 2;
  overflow: hidden;
  translate: -50% -78%;
  background: radial-gradient(
    50% 100% at 50% 100%,
    transparent 54%,
    var(--ylf-palette-pink) 54% 61%,
    var(--ylf-palette-coral) 61% 68%,
    var(--ylf-palette-sun) 68% 75%,
    var(--ylf-palette-green) 75% 82%,
    var(--ylf-palette-cyan) 82% 89%,
    var(--ylf-palette-blue) 89% 96%,
    transparent 96%
  );
  opacity: 0.7;
  pointer-events: none;
  mask-image: linear-gradient(to top, transparent, #000 45%);
  animation: ylf-sky-hero-rainbow 2400ms var(--ylf-ease-standard) forwards;
}

.ylf-sky-hero__bubble {
  position: absolute;
  z-index: 4;
  max-width: 12rem;
  border-radius: 1rem 1rem 1rem 0.25rem;
  padding: 0.35rem 0.7rem;
  color: #1e3a6a;
  background: rgba(255, 255, 255, 0.92);
  box-shadow: 0 10px 24px -12px rgb(15 55 114 / 45%);
  font-size: 0.75rem;
  font-weight: 600;
  white-space: nowrap;
  pointer-events: none;
  translate: -50% -100%;
}

.ylf-sky-hero-bubble-enter-active {
  transition:
    opacity var(--ylf-duration-fast) var(--ylf-ease-standard),
    scale var(--ylf-duration-slow) var(--ylf-ease-spring);
}

.ylf-sky-hero-bubble-leave-active {
  transition: opacity var(--ylf-duration-exit) var(--ylf-ease-standard);
}

.ylf-sky-hero-bubble-enter-from {
  opacity: 0;
  scale: 0.6;
}

.ylf-sky-hero-bubble-leave-to {
  opacity: 0;
}

@keyframes ylf-sky-hero-drift {
  from {
    transform: translateX(-6px);
  }
  to {
    transform: translateX(8px);
  }
}

@keyframes ylf-sky-hero-rain {
  0% {
    opacity: 0;
    transform: translateY(0) scale(0.6);
  }
  15% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translateY(var(--fall)) scale(1);
  }
}

@keyframes ylf-sky-hero-rainbow {
  0% {
    opacity: 0;
    clip-path: inset(0 100% 0 0);
  }
  30% {
    opacity: 0.7;
    clip-path: inset(0 0 0 0);
  }
  75% {
    opacity: 0.7;
  }
  100% {
    opacity: 0;
  }
}

/* 窄屏：去掉远云，云朵缩小并贴边，不压住标题和数据条 */
@media (max-width: 639px) {
  .ylf-sky-hero__cloud--far {
    display: none;
  }

  /* 窄屏头图的文案几乎占满宽度：云躲到右上角编辑按钮后面，不压白字 */
  [data-clouds='full'] .ylf-sky-hero__cloud--billow {
    top: -9%;
    right: -6%;
    width: 88px;
  }

  [data-clouds='full'] .ylf-sky-hero__cloud--bank {
    --w: 180px;
  }

  [data-clouds='full'] .ylf-sky-hero__cloud--puff {
    display: none;
  }

  [data-clouds='mini'] .ylf-sky-hero__cloud--bank {
    right: -14%;
    width: 150px;
  }

  [data-clouds='mini'] .ylf-sky-hero__cloud--puff {
    top: 6%;
    right: -3%;
    width: 76px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ylf-sky-hero__drift,
  .dark .ylf-sky-hero__stars,
  :root[data-sky-phase='night'] .ylf-sky-hero__stars {
    animation: none;
  }

  .ylf-sky-hero__cloud,
  .ylf-sky-hero__drift:has(.ylf-sky-hero__target:hover) .ylf-sky-hero__art {
    translate: none;
  }
}
</style>
