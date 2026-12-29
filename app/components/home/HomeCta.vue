<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import YlfCloud from '@yunlefun/vue/components/YlfCloud.vue'
import { vReveal } from '~/composables/useReveal'
import { useSkyParallax } from '~/composables/useSkyParallax'

interface CtaLink {
  icon?: string
  label: string
  to: RouteLocationRaw
  trailingIcon?: string
  variant?: 'solid' | 'outline'
}

const props = withDefaults(defineProps<{
  title: string
  description?: string
  links?: CtaLink[]
  authAware?: boolean
}>(), {
  authAware: false,
})

const account = useSsoAccountState('/')

const profileLink: CtaLink = {
  label: '个人中心',
  icon: 'i-lucide-circle-user-round',
  to: '/profile',
  variant: 'outline',
}

const resolvedLinks = computed(() => {
  if (!props.authAware || account.value.status === 'guest')
    return props.links
  const primary = props.links?.[0]
  if (!primary)
    return props.links
  if (account.value.status === 'authenticated')
    return [primary, profileLink]
  return [primary]
})

const panel = shallowRef<HTMLElement | null>(null)
const isVisible = useElementVisibility(panel)
useSkyParallax(panel)

// 装饰云只负责层次；带小脸的两朵可以戳，戳一下会下一阵彩色小雨。
const decorClouds = [
  { name: 'far', shape: 'wisp', depth: 0.3, haze: 0.55 },
  { name: 'base', shape: 'bank', depth: 1, haze: 0.05 },
] as const
const pokeClouds = [
  { name: 'puff', shape: 'puff', depth: 0.7, haze: 0.1 },
  { name: 'drifter', shape: 'billow', depth: 0.5, haze: 0.22 },
] as const
const rainColors = [
  'var(--ylf-palette-blue)',
  'var(--ylf-palette-cyan)',
  'var(--ylf-palette-green)',
  'var(--ylf-palette-sun)',
  'var(--ylf-palette-coral)',
  'var(--ylf-palette-pink)',
]

interface Drop {
  id: number
  x: number
  y: number
  fall: number
  delay: number
  color: string
}

interface Rainbow {
  id: number
  x: number
  y: number
  size: number
}

const squished = shallowRef<string | null>(null)
const drops = shallowRef<Drop[]>([])
const rainbows = shallowRef<Rainbow[]>([])
const pokeCount = shallowRef(0)
let seed = 0

function pokeCloud(name: string, event: MouseEvent) {
  const box = panel.value?.getBoundingClientRect()
  const cloud = (event.currentTarget as HTMLElement).getBoundingClientRect()
  pokeCount.value++

  squished.value = null
  requestAnimationFrame(() => {
    squished.value = name
  })

  if (!box)
    return

  // 雨滴从云底中段落下，位置相对整张卡片计算。
  const left = cloud.left - box.left + cloud.width * 0.22
  const span = cloud.width * 0.56
  const bottom = cloud.top - box.top + cloud.height * 0.78
  const batch = Array.from({ length: 9 }, (_, index): Drop => ({
    id: ++seed,
    x: left + (span * (index + Math.random() * 0.6)) / 9,
    y: bottom,
    fall: 70 + Math.random() * 60,
    delay: Math.round(Math.random() * 260),
    color: rainColors[index % rainColors.length]!,
  }))
  drops.value = [...drops.value, ...batch]
  const ids = new Set(batch.map(drop => drop.id))
  setTimeout(() => {
    drops.value = drops.value.filter(drop => !ids.has(drop.id))
  }, 1300)

  // 每下第三阵雨，云边挂出一道小彩虹。
  if (pokeCount.value % 3 === 0) {
    const rainbow = { id: ++seed, x: cloud.left - box.left + cloud.width / 2, y: bottom, size: cloud.width * 0.9 }
    rainbows.value = [...rainbows.value, rainbow]
    setTimeout(() => {
      rainbows.value = rainbows.value.filter(item => item.id !== rainbow.id)
    }, 2400)
  }
}

const wobbling = shallowRef(new Set<string>())

function wobble(name: string) {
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
</script>

<template>
  <section ref="panel" v-reveal.popup class="home-cta" :class="{ 'is-paused': !isVisible }">
    <svg class="home-cta__flight" viewBox="0 0 400 140" fill="none" aria-hidden="true">
      <path d="M2 134C134 117 177 43 126 40C78 37 99 151 292 64" stroke="white" stroke-width="3" stroke-linecap="round" stroke-dasharray="8 9" />
      <PaperPlane x="249" y="3" width="148" height="110" />
    </svg>
    <span class="home-cta__stamp" aria-hidden="true">云乐坊</span>
    <!-- 装饰云同样是软的：只响应指针，点一下 Q 弹，不进入键盘焦点顺序。 -->
    <span
      v-for="cloud in decorClouds"
      :key="cloud.name"
      class="home-cta__decor"
      :class="`home-cta__decor--${cloud.name}`"
      :style="{ '--depth': cloud.depth, '--ylf-cloud-haze': cloud.haze }"
      aria-hidden="true"
      @click="wobble(cloud.name)"
    >
      <YlfCloud
        :shape="cloud.shape"
        :class="{ 'ylf-squish': wobbling.has(cloud.name) }"
        @animationend="settle(cloud.name)"
      />
    </span>
    <button
      v-for="cloud in pokeClouds"
      :key="cloud.name"
      type="button"
      class="home-cta__cloud"
      :class="`home-cta__cloud--${cloud.name}`"
      :style="{ '--depth': cloud.depth, '--ylf-cloud-haze': cloud.haze }"
      aria-label="戳一下云朵，下一阵彩色小雨"
      @click="pokeCloud(cloud.name, $event)"
    >
      <span class="home-cta__cloud-target" aria-hidden="true" />
      <YlfCloud
        :shape="cloud.shape"
        :face="squished === cloud.name"
        class="home-cta__cloud-art"
        :class="{ 'ylf-squish': squished === cloud.name, 'is-squished': squished === cloud.name }"
        @animationend="squished = null"
      />
    </button>
    <span
      v-for="rainbow in rainbows"
      :key="rainbow.id"
      class="home-cta__rainbow"
      :style="{ left: `${rainbow.x}px`, top: `${rainbow.y}px`, width: `${rainbow.size}px` }"
      aria-hidden="true"
    />
    <span
      v-for="drop in drops"
      :key="drop.id"
      class="home-cta__drop"
      :style="{
        'left': `${drop.x}px`,
        'top': `${drop.y}px`,
        '--fall': `${drop.fall}px`,
        '--drop': drop.color,
        'animationDelay': `${drop.delay}ms`,
      }"
      aria-hidden="true"
    />
    <!-- 黄昏时分的几颗早星。 -->
    <span class="home-cta__stars" aria-hidden="true" />

    <div class="home-cta__content">
      <h2 class="ylf-headline">
        {{ title }}
      </h2>
      <p v-if="description">
        {{ description }}
      </p>
      <div v-if="resolvedLinks?.length" class="home-cta__actions">
        <template v-for="(link, index) in resolvedLinks" :key="String(link.to)">
          <HomeBoardingPass v-if="link.to === '/apps'" :to="link.to" :label="link.label" compact />
          <AppButton
            v-else
            :to="link.to"
            :label="link.label"
            :icon="link.icon"
            :trailing-icon="link.trailingIcon"
            size="lg"
            :variant="index === 0 ? 'solid' : 'outline'"
            :color="index === 0 ? 'primary' : 'neutral'"
            class="home-cta__link"
          />
        </template>
      </div>
    </div>
  </section>
</template>

<style scoped>
.home-cta {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  --paper: color-mix(in srgb, var(--cloud-sky-horizon) 56%, var(--ui-bg));
  --stripe: color-mix(in srgb, var(--cloud-sky-top) 52%, var(--ui-bg));
  --ylf-cloud-face-opacity: 0.95;
  --ylf-cloud-face: #365b81;
  border: 0.75rem solid transparent;
  border-radius: var(--ylf-radius-stage);
  padding: clamp(1.75rem, 3vw, 2.5rem) clamp(1rem, 4.5vw, 3.5rem);
  background:
    var(--ylf-paper-grain) 0 0 / 64px 64px padding-box,
    linear-gradient(125deg, var(--paper), color-mix(in srgb, var(--cloud-sky-top) 22%, var(--paper))) padding-box,
    repeating-linear-gradient(-45deg, var(--stripe) 0 1.25rem, var(--ui-bg) 1.25rem 2.5rem) border-box;
}

.dark .home-cta {
  --paper: color-mix(in srgb, var(--cloud-sky-top) 45%, var(--ui-bg));
}

.home-cta.is-paused .home-cta__cloud,
.home-cta.is-paused :deep(.ylf-cloud__eye) {
  animation-play-state: paused;
}

.home-cta__flight {
  position: absolute;
  z-index: 2;
  width: 35%;
  right: 22%;
  top: 9%;
  rotate: -5deg;
  filter: drop-shadow(-4px 8px 5px rgb(25 72 128 / 20%));
}

.home-cta__stamp {
  position: absolute;
  right: 5%;
  top: 5%;
  display: grid;
  width: 4.5rem;
  aspect-ratio: 1;
  place-items: center;
  border: 5px double;
  border-radius: 50%;
  rotate: -15deg;
  color: var(--home-ink);
  opacity: 0.58;
  font-weight: 700;
}

.home-cta__stamp::after {
  position: absolute;
  left: 106%;
  width: 100%;
  height: 20%;
  content: '';
  border-block: 2px solid;
  box-shadow:
    0 6px 0 -2px var(--paper),
    0 9px 0 -3px;
}

.home-cta__stars {
  position: absolute;
  z-index: 1;
  inset: 0 0 45%;
  opacity: 0;
  background:
    radial-gradient(1.5px 1.5px at 18% 22%, #fff4e8, transparent),
    radial-gradient(1px 1px at 31% 12%, #fff4e8, transparent),
    radial-gradient(1.5px 1.5px at 58% 9%, #fff4e8, transparent),
    radial-gradient(1px 1px at 72% 30%, #fff4e8, transparent),
    radial-gradient(1px 1px at 88% 42%, #fff4e8, transparent),
    radial-gradient(1.5px 1.5px at 44% 34%, #fff4e8, transparent);
  transition: opacity var(--ylf-duration-slow) var(--ylf-ease-standard);
}

.dark .home-cta__stars {
  opacity: 0.85;
}

/* ---- clouds ---- */
.home-cta__decor,
.home-cta__cloud {
  position: absolute;
  z-index: 1;
  translate: calc(var(--px, 0) * var(--depth) * var(--ylf-parallax-mouse-x))
    calc(var(--py, 0) * var(--depth) * var(--ylf-parallax-mouse-y));
  transition: translate var(--ylf-parallax-settle) var(--ylf-ease-standard);
}

.home-cta__decor {
  cursor: pointer;
}

.home-cta__decor > :deep(svg) {
  display: block;
}

.home-cta__decor--far {
  top: 12%;
  left: 45%;
  width: 15%;
  opacity: 0.62;
}

.home-cta__decor--base {
  bottom: -40%;
  right: -1%;
  width: 55%;
}

.home-cta__cloud {
  z-index: 2;
  padding: 0;
  border: 0;
  background: none;
  pointer-events: none;
  animation: home-cta-drift 9s ease-in-out infinite alternate;
  -webkit-tap-highlight-color: transparent;
}

.home-cta__cloud--puff {
  top: 27%;
  right: 7%;
  width: clamp(125px, 15vw, 190px);
}

.home-cta__cloud--drifter {
  top: 51%;
  left: 38%;
  width: clamp(130px, 15vw, 180px);
  animation-delay: -4s;
  animation-duration: 11s;
}

/* 只让云朵本体可点。 */
.home-cta__cloud-target {
  position: absolute;
  z-index: 1;
  inset: 22% 14% 14%;
  border-radius: 48%;
  pointer-events: auto;
  cursor: pointer;
}

.home-cta__cloud:focus-visible {
  outline: none;
}

.home-cta__cloud:focus-visible .home-cta__cloud-target {
  outline: 2px solid #fff;
  outline-offset: 4px;
}

.home-cta__cloud-art {
  transform-origin: 50% 85%;
  filter: drop-shadow(-3px 6px 0 color-mix(in srgb, var(--ylf-paper-shadow-color) 28%, transparent));
}

.dark .home-cta__cloud-art {
  filter: drop-shadow(-3px 6px 0 color-mix(in srgb, var(--ylf-paper-shadow-color) 48%, transparent));
}

.home-cta__cloud-art :deep(.ylf-cloud__eye) {
  animation-play-state: paused;
}

.home-cta__cloud:hover .home-cta__cloud-art,
.home-cta__cloud:focus-visible .home-cta__cloud-art,
.home-cta__cloud-art.is-squished {
  --ylf-cloud-face-opacity: 0.85;
}

.home-cta__cloud:hover .home-cta__cloud-art :deep(.ylf-cloud__eye),
.home-cta__cloud:focus-visible .home-cta__cloud-art :deep(.ylf-cloud__eye),
.home-cta__cloud-art.is-squished :deep(.ylf-cloud__eye) {
  animation-play-state: running;
}

.home-cta__drop {
  position: absolute;
  z-index: 2;
  width: 6px;
  height: 10px;
  margin-left: -3px;
  border-radius: 50% 50% 50% 50% / 62% 62% 38% 38%;
  background: var(--drop);
  opacity: 0;
  animation: home-cta-rain 900ms cubic-bezier(0.5, 0, 0.9, 0.6) backwards;
}

.home-cta__rainbow {
  position: absolute;
  z-index: 0;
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
  mask-image: linear-gradient(to top, transparent, #000 45%);
  animation: home-cta-rainbow 2400ms var(--ylf-ease-standard) forwards;
}

.home-cta__content {
  position: relative;
  z-index: 3;
  width: fit-content;
  color: var(--home-ink);
}

.home-cta__content h2 {
  font-size: var(--home-heading);
}

.home-cta__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.875rem;
  margin-top: 1.375rem;
}

.home-cta__actions .home-cta__link {
  min-height: 2.75rem;
  padding-inline: 1.375rem;
  border-radius: 99rem;
  color: #153453;
  background: #fff;
}

.home-cta__actions .home-cta__link:first-child {
  background: #ffde75;
}

.home-cta__actions .home-cta__link:hover {
  box-shadow: inset 0 0 0 1px;
}

@keyframes home-cta-drift {
  from {
    transform: translateX(-8px);
  }
  to {
    transform: translateX(10px);
  }
}

@keyframes home-cta-rain {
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

@keyframes home-cta-rainbow {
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

@media (max-width: 1023px) {
  .home-cta__cloud--drifter,
  .home-cta__decor--far {
    display: none;
  }

  .home-cta__flight {
    width: 30%;
    top: 18%;
  }
}

@media (max-width: 767px) {
  .home-cta {
    padding: 1.5rem 0.75rem 8.75rem;
    border-width: 0.5rem;
    text-align: center;
  }

  .home-cta__content {
    margin-inline: auto;
  }

  .home-cta__actions {
    gap: 0.5rem;
    margin-top: 1rem;
    justify-content: center;
  }

  .home-cta__actions .home-cta__link {
    padding-inline: 0.875rem;
  }

  .home-cta__flight {
    width: min(58%, 15rem);
    right: 39%;
    top: auto;
    bottom: 10%;
  }

  .home-cta__stamp {
    top: auto;
    bottom: 20%;
    font-size: 0.75rem;
    width: 3.5rem;
  }

  .home-cta__cloud--puff {
    top: auto;
    right: 1%;
    bottom: 6%;
    width: 38%;
    max-width: 10rem;
  }

  .home-cta__decor--base {
    bottom: -19%;
    width: 83%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-cta__cloud,
  .home-cta__cloud-art.is-squished {
    animation: none;
  }

  .home-cta__drop,
  .home-cta__rainbow {
    display: none;
  }

  .home-cta__decor,
  .home-cta__cloud {
    transition: none;
  }
}
</style>
