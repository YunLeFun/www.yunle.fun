<script setup lang="ts">
import YlfCloud from '@yunlefun/vue/components/YlfCloud.vue'

withDefaults(defineProps<{
  paused?: boolean
}>(), {
  paused: false,
})

// depth 决定视差幅度：越靠前的云跟随鼠标与滚动移动得越多。
// haze 是空气透视：越远的云越接近天空的颜色、对比越低。
const clouds = [
  { name: 'distant', shape: 'wisp', duration: '54s', delay: '-18s', depth: 0.25, haze: 0.6, enter: 380 },
  { name: 'high', shape: 'puff', duration: '46s', delay: '-12s', depth: 0.45, haze: 0.38, enter: 260 },
  { name: 'main', shape: 'billow', duration: '42s', delay: '-6s', depth: 0.7, haze: 0, enter: 120 },
  { name: 'foreground', shape: 'heap', duration: '58s', delay: '-22s', depth: 1, haze: 0, enter: 0 },
  { name: 'low', shape: 'bank', duration: '62s', delay: '-30s', depth: 0.85, haze: 0.14, enter: 60 },
] as const

const glints = [[5, 27, 14], [40, 18, 12], [61, 35, 20], [84, 25, 15], [58, 72, 17], [95, 51, 12]]

const stars = [
  { x: 8, y: 9, s: 2, d: 0 },
  { x: 17, y: 22, s: 1.5, d: 1.2 },
  { x: 29, y: 6, s: 2.5, d: 2.1 },
  { x: 41, y: 16, s: 1.5, d: 0.6 },
  { x: 47, y: 4, s: 2, d: 2.8 },
  { x: 56, y: 26, s: 1.5, d: 1.7 },
  { x: 63, y: 8, s: 2, d: 0.3 },
  { x: 71, y: 19, s: 1.5, d: 2.4 },
  { x: 79, y: 5, s: 2.5, d: 1 },
  { x: 88, y: 14, s: 1.5, d: 3.1 },
  { x: 94, y: 30, s: 2, d: 1.5 },
  { x: 36, y: 31, s: 1.5, d: 2.6 },
]

// 主云可以戳：回弹一下、换一句话、撒一把多巴胺彩纸；连戳几下它会飘走再回来。
const pokeLines = [
  '软的，真的是软的。',
  '云朵：别闹，我在上班。',
  '再戳就要飘走啦。',
  '我又飘回来啦。',
]
const confettiColors = [
  'var(--ylf-palette-blue)',
  'var(--ylf-palette-cyan)',
  'var(--ylf-palette-green)',
  'var(--ylf-palette-sun)',
  'var(--ylf-palette-coral)',
  'var(--ylf-palette-pink)',
]

interface Confetti {
  id: number
  x: number
  y: number
  dx: number
  dy: number
  rotate: number
  color: string
  shape: 'dot' | 'chip' | 'star'
}

const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
const root = shallowRef<HTMLElement | null>(null)
const pokes = shallowRef(0)
const squish = shallowRef(false)
const away = shallowRef(false)
let hintTimer: ReturnType<typeof setTimeout> | undefined
const hintVisible = shallowRef(false)
const confetti = shallowRef<Confetti[]>([])
let confettiSeed = 0
const { collect } = useCloudCollection()

const caption = computed(() => {
  if (pokes.value === 0)
    return '戳一下试试？'
  if (pokes.value <= pokeLines.length)
    return pokeLines[pokes.value - 1]
  return `这朵云已经被你戳了 ${pokes.value} 下`
})

function burst(x: number, y: number, count: number, puff = false) {
  const pieces = Array.from({ length: count }, (_, index): Confetti => {
    const angle = (Math.PI * 2 * index) / count + Math.random() * 0.6
    const distance = (puff ? 24 : 46) + Math.random() * (puff ? 30 : 70)
    return {
      id: ++confettiSeed,
      x,
      y,
      dx: Math.cos(angle) * distance,
      dy: Math.sin(angle) * distance - 24,
      rotate: Math.round(Math.random() * 540 - 270),
      // 普通的云只吐出几团小白絮；彩纸留给会说话的主云。
      color: puff ? 'rgb(255 255 255 / 88%)' : confettiColors[index % confettiColors.length]!,
      shape: puff ? 'dot' : index % 3 === 0 ? 'star' : 'chip',
    }
  })
  confetti.value = [...confetti.value, ...pieces]
  const ids = new Set(pieces.map(piece => piece.id))
  setTimeout(() => {
    confetti.value = confetti.value.filter(piece => !ids.has(piece.id))
  }, 1100)
}

function poke(event: MouseEvent) {
  if (away.value)
    return

  pokes.value++
  collect()
  clearTimeout(hintTimer)
  hintVisible.value = true
  hintTimer = setTimeout(() => {
    hintVisible.value = false
  }, 3200)

  const box = root.value?.getBoundingClientRect()
  const target = (event.currentTarget as HTMLElement).getBoundingClientRect()
  // 键盘触发时没有指针坐标，从云朵中心撒彩纸。
  const clientX = event.detail === 0 ? target.left + target.width / 2 : event.clientX
  const clientY = event.detail === 0 ? target.top + target.height / 2 : event.clientY
  if (box)
    burst(clientX - box.left, clientY - box.top, pokes.value === 3 ? 18 : 10)

  if (pokes.value === 3 && !reducedMotion.value) {
    away.value = true
    return
  }

  squish.value = false
  requestAnimationFrame(() => {
    squish.value = true
  })
}

// 其余的云也是软的：点一下 Q 弹回去，再吐几团小白絮。它们只响应指针，不进入键盘焦点顺序。
const wobbling = shallowRef(new Set<string>())

function wobble(name: string, event: MouseEvent) {
  collect()
  const box = root.value?.getBoundingClientRect()
  if (box)
    burst(event.clientX - box.left, event.clientY - box.top, 6, true)

  const next = new Set(wobbling.value)
  next.delete(name)
  wobbling.value = next
  requestAnimationFrame(() => {
    wobbling.value = new Set(wobbling.value).add(name)
  })
}

function settle(name: string) {
  const next = new Set(wobbling.value)
  next.delete(name)
  wobbling.value = next
}

function onCloudAnimationEnd(event: AnimationEvent) {
  if (event.animationName.includes('home-cloud-away')) {
    away.value = false
    pokes.value = 4
  }
  squish.value = false
}

onBeforeUnmount(() => {
  clearTimeout(hintTimer)
})
</script>

<template>
  <div ref="root" class="home-hero-sky" :class="{ 'is-paused': paused }">
    <div class="home-hero-sky__stars" aria-hidden="true">
      <span
        v-for="(star, index) in stars"
        :key="index"
        :style="{ 'left': `${star.x}%`, 'top': `${star.y}%`, '--star-size': `${star.s}px`, 'animationDelay': `${star.d}s` }"
      />
    </div>

    <div class="home-hero-sky__glints" aria-hidden="true">
      <i v-for="(glint, i) in glints" :key="i" :style="{ left: `${glint[0]}%`, top: `${glint[1]}%`, width: `${glint[2]}px` }" />
    </div>

    <div class="home-hero-sky__celestial" aria-hidden="true">
      <!-- 穿过云隙的丁达尔光束，向标题方向斜斜洒下。 -->
      <span class="home-hero-sky__rays">
        <span v-for="angle in [16, 34, 52, 70]" :key="angle" :style="{ '--ray': `${angle}deg` }" />
      </span>
      <!-- 月光不打光束，只在月亮周围晕开一圈柔光。 -->
      <span class="home-hero-sky__halo" />
      <span class="home-hero-sky__sun" />
      <span class="home-hero-sky__moon" />
    </div>

    <span
      v-for="cloud in clouds"
      :key="cloud.name"
      class="home-hero-sky__layer"
      :class="`home-hero-sky__layer--${cloud.name}`"
      :style="{ '--depth': cloud.depth, '--enter-delay': `${cloud.enter}ms` }"
    >
      <component
        :is="cloud.name === 'main' ? 'button' : 'span'"
        class="home-hero-sky__float"
        :class="{ 'home-hero-sky__poke': cloud.name === 'main' }"
        v-bind="cloud.name === 'main' ? { 'type': 'button', 'aria-label': '戳一下云朵' } : { 'aria-hidden': 'true' }"
        @click="cloud.name === 'main' ? poke($event) : undefined"
      >
        <span v-if="cloud.name === 'main'" class="home-hero-sky__poke-target" aria-hidden="true" />
        <span v-else class="home-hero-sky__poke-target" @click="wobble(cloud.name, $event)" />
        <span
          class="home-hero-sky__squish"
          :class="cloud.name === 'main' ? { 'ylf-squish': squish, 'is-squished': squish, 'is-away': away } : { 'ylf-squish': wobbling.has(cloud.name) }"
          @animationend="cloud.name === 'main' ? onCloudAnimationEnd($event) : settle(cloud.name)"
        >
          <YlfCloud
            class="home-hero-sky__cloud"
            :shape="cloud.shape"
            :face="cloud.name === 'main'"
            :style="{ '--drift-duration': cloud.duration, '--drift-delay': cloud.delay, '--ylf-cloud-haze': cloud.haze }"
          />
        </span>
      </component>

      <span
        v-if="cloud.name === 'main'"
        class="home-hero-sky__bubble"
        :class="{ 'is-visible': hintVisible && !away }"
        aria-live="polite"
      >
        <span :key="caption">{{ caption }}</span>
      </span>
    </span>

    <span
      v-for="piece in confetti"
      :key="piece.id"
      class="home-hero-sky__confetti"
      :class="`home-hero-sky__confetti--${piece.shape}`"
      :style="{
        'left': `${piece.x}px`,
        'top': `${piece.y}px`,
        '--dx': `${piece.dx}px`,
        '--dy': `${piece.dy}px`,
        '--rot': `${piece.rotate}deg`,
        '--confetti': piece.color,
      }"
      aria-hidden="true"
    />
  </div>
</template>

<style scoped>
.home-hero-sky {
  --ylf-cloud-highlight: var(--cloud-light);
  --ylf-cloud-body: color-mix(in srgb, var(--cloud-light) 78%, var(--cloud-shade));
  --ylf-cloud-shade: var(--cloud-shade);
  --ylf-cloud-shadow: var(--cloud-deep);
  --ylf-cloud-rim: var(--cloud-light);
  --ylf-cloud-haze-color: var(--cloud-sky-horizon);
  --home-ray-color: var(--ylf-atmo-ray);
  position: absolute;
  inset: 0;
  overflow: hidden;
  isolation: isolate;
  contain: layout style paint;
  pointer-events: none;
}

/* ---- stars (dusk only) ---- */
.home-hero-sky__stars {
  position: absolute;
  inset: 0 0 50%;
  opacity: 0;
  transition: opacity var(--ylf-duration-slow) var(--ylf-ease-standard);
}

.home-hero-sky__stars span {
  position: absolute;
  width: var(--star-size);
  height: var(--star-size);
  border-radius: 50%;
  background: #fff7ea;
  box-shadow: 0 0 6px 1px rgb(255 240 220 / 55%);
}

[data-sky-phase='night'] .home-hero-sky__stars {
  opacity: 0.55;
}

[data-sky-phase='night'] .home-hero-sky__stars span {
  animation: home-star-twinkle 3.6s ease-in-out infinite;
}

.dark .home-hero-sky__stars {
  opacity: 1;
}

.dark .home-hero-sky__stars span {
  animation: home-star-twinkle 3.6s ease-in-out infinite;
}

.home-hero-sky__glints i {
  position: absolute;
  aspect-ratio: 0.8;
  background: #ffeb9e;
  clip-path: polygon(50% 0, 60% 39%, 100% 50%, 60% 60%, 50% 100%, 40% 60%, 0 50%, 40% 39%);
}

/* ---- sun / moon ---- */
.home-hero-sky__celestial {
  position: absolute;
  top: 16%;
  right: 29%;
  width: clamp(64px, 7vw, 104px);
  aspect-ratio: 1;
  translate: calc(var(--px, 0) * -6px) calc(var(--py, 0) * -4px + var(--scroll, 0) * 0.18px);
  transition: translate 1100ms var(--ylf-ease-standard);
  animation: home-sky-rise 1400ms var(--ylf-ease-spring) 240ms backwards;
}

.home-hero-sky__rays {
  position: absolute;
  z-index: -1;
  top: 50%;
  left: 50%;
  /* 模糊放在外层：clip-path 在 filter 之后生效，写在光束自身上会把柔边重新裁硬。 */
  filter: blur(12px);
  will-change: opacity;
  animation: home-ray-breathe 9s ease-in-out infinite;
  transition: opacity var(--ylf-duration-slow) var(--ylf-ease-standard);
}

[data-sky-phase='night'] .home-hero-sky__rays,
.dark .home-hero-sky__rays {
  opacity: 0;
  animation: none;
}

.dark .home-hero-sky__sun::before,
.dark .home-hero-sky__sun::after {
  animation: none;
}

.home-hero-sky__rays span {
  position: absolute;
  top: 0;
  left: -3.5rem;
  width: 7rem;
  height: min(58vh, 460px);
  background: linear-gradient(var(--home-ray-color), transparent 80%);
  clip-path: polygon(44% 0, 56% 0, 100% 100%, 0 100%);
  transform-origin: 50% 0;
  rotate: var(--ray);
}

.home-hero-sky__halo {
  position: absolute;
  inset: -70%;
  border-radius: 50%;
  background: radial-gradient(circle, rgb(255 222 200 / 30%) 0, rgb(255 210 190 / 12%) 38%, transparent 68%);
  opacity: 0;
  transition: opacity var(--ylf-duration-slow) var(--ylf-ease-standard);
}

.dark .home-hero-sky__halo {
  opacity: 1;
  animation: home-sun-halo 6s ease-in-out infinite;
}

.home-hero-sky__sun,
.home-hero-sky__moon {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  transition:
    opacity var(--ylf-duration-slow) var(--ylf-ease-standard),
    transform var(--ylf-duration-slow) var(--ylf-ease-spring);
}

.home-hero-sky__sun {
  border: 1px solid color-mix(in srgb, var(--ylf-palette-sun) 70%, #fff);
  background: radial-gradient(circle at 36% 32%, #fff6c4, var(--ylf-palette-sun) 62%);
  box-shadow:
    inset 0 3px 6px rgb(255 255 255 / 55%),
    0 0 60px 18px rgb(255 236 150 / 38%);
}

.home-hero-sky__sun::before,
.home-hero-sky__sun::after {
  content: '';
  position: absolute;
  inset: -18%;
  filter: blur(11px);
  border-radius: 50%;
  background: color-mix(in srgb, var(--ylf-palette-sun) 16%, transparent);
  animation: home-sun-halo 4.8s ease-in-out infinite;
}

.home-hero-sky__sun::after {
  inset: -38%;
  background: color-mix(in srgb, var(--ylf-palette-sun) 8%, transparent);
  animation-delay: -2.4s;
}

.home-hero-sky__moon {
  opacity: 0;
  background:
    radial-gradient(circle at 30% 78%, rgb(140 104 120 / 28%), transparent 48%),
    radial-gradient(circle at 62% 28%, #fff8ec, #ffe3c4 55%, #f2b99c);
  box-shadow: 0 0 46px 10px rgb(255 214 190 / 30%);
  mask-image: radial-gradient(circle at 74% 30%, transparent 40%, #000 41%);
  transform: translateY(14px) rotate(-18deg) scale(0.9);
}

[data-sky-phase='night'] .home-hero-sky__sun,
.dark .home-hero-sky__sun {
  opacity: 0;
  transform: translateY(24px) scale(0.85);
}

[data-sky-phase='night'] .home-hero-sky__moon,
.dark .home-hero-sky__moon {
  opacity: 1;
  transform: rotate(-18deg);
}

/* ---- cloud layers: scroll parallax › pointer parallax › squish › drift ---- */
.home-hero-sky__layer {
  position: absolute;
  z-index: 1;
  width: var(--cloud-width);
  translate: 0 calc(var(--scroll, 0) * var(--depth) * var(--ylf-parallax-scroll));
  animation: home-cloud-enter 1500ms var(--ylf-ease-spring) var(--enter-delay) backwards;
}

.home-hero-sky__float {
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  translate: calc(var(--px, 0) * var(--depth) * var(--ylf-parallax-mouse-x))
    calc(var(--py, 0) * var(--depth) * var(--ylf-parallax-mouse-y));
  transition: translate var(--ylf-parallax-settle) var(--ylf-ease-standard);
}

.home-hero-sky__squish {
  display: block;
  transform-origin: 50% 85%;
}

.home-hero-sky__cloud {
  opacity: var(--cloud-opacity, 1);
  /* 全站纸艺质感：保持利落剪纸边缘，不做模糊，用左下彩影与顶部亮边交代厚度。 */
  filter: var(
    --cloud-paper-shadow,
    drop-shadow(-4px 6px 0 color-mix(in srgb, var(--ylf-paper-shadow-color) 24%, transparent))
  );
  mask-image: linear-gradient(#000 72%, rgb(0 0 0 / 90%) 84%, transparent 99%);
  will-change: transform;
  transform: translate3d(0, 0, 0) scaleX(var(--cloud-flip, 1));
  animation: home-cloud-drift var(--drift-duration) ease-in-out var(--drift-delay) infinite alternate;
}

.dark .home-hero-sky__cloud {
  --cloud-paper-shadow: drop-shadow(0 -1.5px 0 var(--ylf-paper-rim));
}

.home-hero-sky__layer--distant {
  --cloud-width: clamp(130px, 14vw, 210px);
  --cloud-opacity: 0.7;
  --cloud-paper-shadow: drop-shadow(-2px 4px 0 color-mix(in srgb, var(--ylf-paper-shadow-color) 16%, transparent));
  top: 18%;
  right: 32%;
}

.home-hero-sky__layer--high {
  --cloud-width: clamp(120px, 13vw, 200px);
  --cloud-opacity: 0.86;
  --cloud-paper-shadow: drop-shadow(-3px 5px 0 color-mix(in srgb, var(--ylf-paper-shadow-color) 20%, transparent));
  --cloud-flip: -1;
  top: 31%;
  right: -5%;
}

.home-hero-sky__layer--main {
  --cloud-width: clamp(245px, 28vw, 435px);
  --ylf-cloud-face-opacity: 0.93;
  --ylf-cloud-face: #42648a;
  z-index: 3;
  top: 26%;
  right: 8%;
}

.home-hero-sky__layer--foreground {
  --cloud-width: clamp(480px, 52vw, 780px);
  z-index: 4;
  right: -12%;
  bottom: -13%;
}

.home-hero-sky__layer--low {
  --cloud-width: clamp(320px, 38vw, 560px);
  --cloud-opacity: 0.78;
  z-index: 4;
  left: -11%;
  bottom: -4%;
}

/* ---- the pokeable cloud ---- */
.home-hero-sky__poke {
  position: relative;
  pointer-events: none;
  -webkit-tap-highlight-color: transparent;
}

.home-hero-sky__poke:focus-visible {
  outline: none;
}

/* 只让云朵本体可点，避免整片天空都变成按钮。 */
.home-hero-sky__poke-target {
  position: absolute;
  z-index: 1;
  inset: 16% 14% 19% 10%;
  border-radius: 48%;
  pointer-events: auto;
  cursor: pointer;
}

.home-hero-sky__poke:focus-visible .home-hero-sky__poke-target {
  outline: 2px solid #fff;
  outline-offset: 4px;
}

.home-hero-sky__poke:is(:hover, :focus-visible) .home-hero-sky__cloud {
  --ylf-cloud-face-opacity: 1;
}

.home-hero-sky__squish.is-away {
  animation: home-cloud-away 2600ms var(--ylf-ease-standard);
}

.home-hero-sky__bubble {
  position: absolute;
  z-index: 2;
  top: 2%;
  left: 14%;
  max-width: 15rem;
  padding: 0.45rem 0.8rem;
  border: 1px solid var(--ylf-mat-bubble-border);
  border-radius: 1rem 1rem 1rem 0.3rem;
  background: var(--ylf-mat-bubble-bg);
  box-shadow: var(--ylf-mat-bubble-shadow);
  color: var(--ylf-mat-bubble-text);
  font-size: 0.8rem;
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
  opacity: 0;
  translate: calc(var(--px, 0) * var(--depth) * var(--ylf-parallax-mouse-x))
    calc(var(--py, 0) * var(--depth) * var(--ylf-parallax-mouse-y));
  transform: translateY(8px) scale(0.8);
  transform-origin: 0 100%;
  transition:
    opacity var(--ylf-duration-fast) var(--ylf-ease-standard),
    transform var(--ylf-duration-slow) var(--ylf-ease-spring),
    translate var(--ylf-parallax-settle) var(--ylf-ease-standard);
}

.home-hero-sky__poke:is(:hover, :focus-visible) + .home-hero-sky__bubble,
.home-hero-sky__bubble.is-visible {
  opacity: 1;
  transform: none;
}

.home-hero-sky__bubble > span {
  display: inline-block;
  animation: home-bubble-pop 420ms var(--ylf-ease-spring);
}

/* ---- confetti: two-sided tumbling cut-paper slips ---- */
.home-hero-sky__confetti {
  position: absolute;
  z-index: 6;
  width: 9px;
  height: 9px;
  margin: -4.5px 0 0 -4.5px;
  background: var(--confetti);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 45%);
  animation: home-confetti 1050ms cubic-bezier(0.15, 0.7, 0.3, 1) forwards;
}

.home-hero-sky__confetti--dot {
  border-radius: 50%;
}

.home-hero-sky__confetti--chip {
  width: 7px;
  height: 13px;
  border-radius: 1.5px;
}

.home-hero-sky__confetti--star {
  width: 11px;
  height: 11px;
  clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%);
}

/* Pause decorative sky animations when scrolled out of view. */
.home-hero-sky.is-paused .home-hero-sky__stars span,
.home-hero-sky.is-paused .home-hero-sky__rays,
.home-hero-sky.is-paused .home-hero-sky__halo,
.home-hero-sky.is-paused .home-hero-sky__sun::before,
.home-hero-sky.is-paused .home-hero-sky__sun::after,
.home-hero-sky.is-paused .home-hero-sky__cloud,
.home-hero-sky.is-paused :deep(.ylf-cloud__eye) {
  animation-play-state: paused;
}

@keyframes home-cloud-drift {
  from {
    transform: translate3d(-10px, 4px, 0) scaleX(var(--cloud-flip, 1));
  }
  to {
    transform: translate3d(12px, -5px, 0) scaleX(var(--cloud-flip, 1));
  }
}

@keyframes home-cloud-enter {
  from {
    opacity: 0;
    transform: translateX(calc(var(--depth) * 90px)) scale(0.92);
  }
}

@keyframes home-ray-breathe {
  0%,
  100% {
    opacity: 0.55;
  }
  50% {
    opacity: 1;
  }
}

@keyframes home-sky-rise {
  from {
    opacity: 0;
    transform: translateY(48px) scale(0.8);
  }
}

@keyframes home-sun-halo {
  0%,
  100% {
    transform: scale(0.94);
    opacity: 0.7;
  }
  50% {
    transform: scale(1.06);
    opacity: 1;
  }
}

@keyframes home-star-twinkle {
  0%,
  100% {
    opacity: 0.25;
    transform: scale(0.7);
  }
  50% {
    opacity: 1;
    transform: scale(1.15);
  }
}

@keyframes home-cloud-away {
  10% {
    transform: scale(1.05, 0.9);
  }
  38% {
    opacity: 0;
    transform: translate(140px, -120px) scale(0.7) rotate(8deg);
  }
  62% {
    opacity: 0;
    transform: translate(-160px, 30px) scale(0.85);
  }
  86% {
    opacity: 1;
    transform: translate(10px, 0) scale(1.02);
  }
}

@keyframes home-bubble-pop {
  from {
    opacity: 0;
    transform: translateY(6px) scale(0.9);
  }
}

@keyframes home-confetti {
  0% {
    opacity: 1;
    transform: translate(0, 0) rotate3d(1, 0.6, 0.2, 0deg) scale(0.45);
  }
  70% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate(var(--dx), calc(var(--dy) + 44px)) rotate3d(1, 0.8, 0.4, var(--rot)) scale(1);
  }
}

@media (max-width: 767px) {
  .home-hero-sky__layer--distant .home-hero-sky__cloud,
  .home-hero-sky__layer--high .home-hero-sky__cloud {
    filter: none;
  }

  .home-hero-sky__celestial {
    top: 4.8rem;
    right: 13%;
  }

  .home-hero-sky__layer--distant {
    top: 5.5rem;
    right: 40%;
  }

  .home-hero-sky__glints,
  .home-hero-sky__layer--high {
    display: none;
  }

  .home-hero-sky__layer--main {
    --cloud-width: 9.5rem;
    top: 5.2rem;
    right: -0.5rem;
  }

  .home-hero-sky__layer--foreground {
    --cloud-width: 400px;
    right: -48%;
    bottom: -11%;
  }

  .home-hero-sky__layer--low {
    --cloud-width: 260px;
    left: -25%;
    bottom: -11%;
  }

  /* 手机上主云贴着底边，提示气泡容易压住按钮。 */
  .home-hero-sky__bubble {
    display: none;
  }
}

@media (min-width: 768px) and (max-width: 1023px) {
  .home-hero-sky__layer--main {
    --cloud-width: 27vw;
    right: 8%;
    top: 30%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-hero-sky__layer,
  .home-hero-sky__celestial,
  .home-hero-sky__rays,
  .home-hero-sky__halo,
  .home-hero-sky__cloud,
  .home-hero-sky__sun::before,
  .home-hero-sky__sun::after,
  .home-hero-sky__stars span,
  .home-hero-sky__squish,
  .home-hero-sky__bubble > span {
    animation: none !important;
  }

  .home-hero-sky__confetti {
    display: none;
  }
}
</style>
