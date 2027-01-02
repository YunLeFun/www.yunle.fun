<script setup lang="ts">
import type { SsoAccountState, SsoExplorerApp } from '~/types/app-explorer'
import AppProductIcon from './AppProductIcon.vue'

const props = withDefaults(defineProps<{
  apps: SsoExplorerApp[]
  account: SsoAccountState
  reducedMotion?: boolean
}>(), { reducedMotion: false })
defineEmits<{ scrollToGrid: [] }>()

const wide = useMediaQuery('(min-width: 768px)')
const mounted = useMounted()
// 以应用序号为准，切换横竖屏时保留当前应用；SSR 与接管首帧都只展示一架。
const current = shallowRef(0)
const perPage = computed(() => mounted.value && wide.value ? 3 : 1)
const pageCount = computed(() => Math.ceil(props.apps.length / perPage.value))
const page = computed(() => Math.floor(current.value / perPage.value))
const offset = computed(() => page.value * perPage.value)
const destinations = computed(() => props.apps.slice(offset.value, offset.value + perPage.value))
const host = useTemplateRef('host')
const hovered = shallowRef(false)
const focused = shallowRef(false)
const paused = shallowRef(false)
const inView = shallowRef(false)
const visibility = useDocumentVisibility()
const { isPaused: globalMotionPaused } = useMotionPreference()
const effectiveReducedMotion = computed(() => props.reducedMotion || globalMotionPaused.value)
const running = computed(() => pageCount.value > 1 && !effectiveReducedMotion.value && !paused.value
  && !hovered.value && !focused.value && inView.value && visibility.value === 'visible')

useIntersectionObserver(host, ([entry]) => {
  inView.value = Boolean(entry?.isIntersecting)
}, { threshold: 0.15 })

function move(direction: -1 | 1) {
  const count = pageCount.value
  if (count > 1)
    current.value = ((page.value + direction + count) % count) * perPage.value
}

const { pause, resume } = useIntervalFn(() => move(1), 6500, { immediate: false })
watch(running, value => value ? resume() : pause(), { immediate: true })
watch(() => props.apps.length, (length) => {
  current.value = Math.min(current.value, Math.max(0, length - 1))
})

function leaveFocus(event: FocusEvent) {
  focused.value = Boolean(host.value?.contains(event.relatedTarget as Node | null))
}

function togglePlayback() {
  paused.value = !paused.value
  // 恢复播放时忽略播放键自身的悬停与焦点，直到再次移入或聚焦应用。
  if (!paused.value) {
    hovered.value = false
    focused.value = false
  }
}
</script>

<template>
  <section
    v-if="apps.length"
    ref="host"
    class="cloud-flight"
    :class="{ 'is-paused': !running, 'is-static': effectiveReducedMotion }"
    aria-label="云端直飞，发现统一账号应用"
    aria-roledescription="轮播"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
    @focusin="focused = true"
    @focusout="leaveFocus"
  >
    <header class="cloud-flight__header">
      <h2>云端直飞</h2>
      <p>用同一个账号，打开喜欢的应用。</p>
    </header>
    <NuxtLink :to="account.to" class="cloud-flight__account">
      <span>{{ account.status === 'authenticated' ? account.displayName : '云乐坊账号' }}</span>
      <Icon name="i-lucide-arrow-up-right" aria-hidden="true" />
    </NuxtLink>

    <svg class="cloud-flight__trail" viewBox="0 0 1000 420" preserveAspectRatio="none" fill="none" aria-hidden="true">
      <path d="M-10 327C125 135 249 285 351 204S529 207 625 152S766 201 893 54" stroke="white" stroke-width="2.5" stroke-dasharray="6 9" stroke-linecap="round" />
    </svg>
    <div
      class="cloud-flight__destinations"
      :aria-live="running ? 'off' : 'polite'"
      aria-atomic="true"
    >
      <a
        v-for="(app, index) in destinations"
        :key="app.appId"
        class="cloud-flight__destination"
        :href="app.origin"
        :title="`${app.name} · ${app.description}`"
        target="_blank"
        rel="noopener noreferrer"
        :data-app-id="app.appId"
        :style="{ '--position': index - (destinations.length - 1) / 2 }"
        @mouseenter="hovered = true"
        @focus="current = offset + index"
      >
        <span class="cloud-flight__plane" aria-hidden="true">
          <PaperPlane />
          <svg class="cloud-flight__cord" viewBox="0 0 24 48" fill="none">
            <path d="M8 1Q30 29 10 41Q-3 26 8 1Z" stroke="#ffc855" stroke-width="3" />
          </svg>
        </span>
        <span class="cloud-flight__tag">
          <AppProductIcon :app="app" />
          <span class="cloud-flight__name">{{ app.name }}</span>
          <Icon name="i-lucide-arrow-up-right" class="shrink-0" aria-hidden="true" />
        </span>
        <span class="sr-only">，{{ app.description }}，在新标签页打开</span>
      </a>
    </div>

    <footer class="cloud-flight__footer">
      <div class="cloud-flight__controls" role="group" aria-label="应用轮播控制">
        <button type="button" aria-label="上一班应用" :disabled="pageCount < 2" @click="move(-1)">
          <Icon name="i-lucide-chevron-left" aria-hidden="true" />
        </button>
        <span class="cloud-flight__position">{{ page + 1 }} / {{ pageCount }}</span>
        <button type="button" aria-label="下一班应用" :disabled="pageCount < 2" @click="move(1)">
          <Icon name="i-lucide-chevron-right" aria-hidden="true" />
        </button>
        <button
          v-if="!effectiveReducedMotion && pageCount > 1"
          type="button"
          :aria-pressed="paused"
          :aria-label="paused ? '播放应用轮播' : '暂停应用轮播'"
          @click="togglePlayback"
        >
          <Icon :name="paused ? 'i-lucide-play' : 'i-lucide-pause'" aria-hidden="true" />
        </button>
      </div>
      <button class="cloud-flight__all" type="button" aria-label="前往云端轻应用" @click="$emit('scrollToGrid')">
        <span><span class="hidden sm:inline">云端</span>轻应用</span>
        <Icon name="i-lucide-arrow-down" aria-hidden="true" />
      </button>
    </footer>
  </section>
</template>

<style scoped>
.cloud-flight {
  --inset: clamp(1.25rem, 3.6vw, 3.5rem);
  --ink: #143e68;
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border-radius: var(--ylf-radius-stage);
  height: clamp(25rem, 42vw, 32rem);
  background: var(--cloud-sky-top);
  color: var(--ink);
  scroll-margin-top: 5.5rem;
}

.cloud-flight::before {
  position: absolute;
  z-index: -1;
  inset: 0;
  content: '';
  background: url('~/assets/art/cloud-flight.webp') center / 100% 100% no-repeat;
}

.dark .cloud-flight::before,
[data-sky-phase='night'] .cloud-flight::before {
  filter: saturate(0.72) brightness(0.72) hue-rotate(22deg);
}

.cloud-flight__header {
  position: absolute;
  left: var(--inset);
  top: 9%;
  color: white;
  text-shadow: 0 2px 8px rgb(8 58 126 / 30%);
}

.cloud-flight__header h2 {
  width: fit-content;
  font-family: var(--ylf-font-heading);
  font-weight: 750;
  line-height: 1.22;
  letter-spacing: 0.04em;
  font-size: clamp(2rem, 3.9vw, 3.5rem);
}

.cloud-flight__header p {
  margin-top: 0.5rem;
  font-size: clamp(0.875rem, 1.5vw, 1.1875rem);
}

.cloud-flight__account,
.cloud-flight__all,
.cloud-flight__controls button {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  gap: 0.4rem;
  min-height: 2.75rem;
  padding-inline: 1rem;
  border-radius: 99rem;
  background: rgb(255 255 255 / 90%);
  box-shadow: 0 3px 12px -4px rgb(20 68 112 / 27%);
  font-weight: 600;
  cursor: pointer;
}

.cloud-flight__account {
  position: absolute;
  right: var(--inset);
  top: 9%;
  max-width: 32%;
}

.cloud-flight__account span:first-child {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cloud-flight__trail {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  opacity: 0.9;
}

.cloud-flight__destination {
  --app-icon-size: clamp(2rem, 3.4vw, 3rem);
  position: absolute;
  top: calc(52% - var(--position) * 11%);
  left: calc(52% + var(--position) * 29%);
  translate: -50% 0;
  min-width: 20%;
  width: max-content;
  max-width: 27%;
  border-radius: 0.875rem;
  rotate: -6deg;
  filter: drop-shadow(-4px 8px 6px rgb(14 55 108 / 20%));
}

.cloud-flight__plane {
  position: absolute;
  z-index: 1;
  bottom: calc(100% + 0.375rem);
  left: 1.375rem;
  width: clamp(5rem, 10.5vw, 9.25rem);
  translate: -48% 0;
  transform-origin: 48% 100%;
  rotate: 5deg;
}

.cloud-flight__cord {
  position: absolute;
  bottom: -2rem;
  left: calc(48% - 0.625rem);
  width: 1.5rem;
  z-index: -1;
}

.cloud-flight__tag {
  display: flex;
  gap: 0.625rem;
  min-height: 3.75rem;
  padding: 0.875rem 1rem 0.875rem 2.5rem;
  align-items: center;
  justify-content: center;
  border-radius: inherit;
  background:
    var(--ylf-paper-grain) 0 0 / 64px 64px,
    #fffcf5;
  box-shadow:
    inset 0 2px white,
    inset 0 -3px #e4eaf1;
  clip-path: polygon(0 0, 91% 0, 100% 32%, 100% 100%, 0 100%);
}

.cloud-flight__tag::before {
  content: '';
  position: absolute;
  left: 0.875rem;
  top: 0.875rem;
  width: 0.875rem;
  height: 0.875rem;
  border-radius: 50%;
  background: #7194a8;
  border: 3px solid #ffc65a;
}

.cloud-flight__name {
  font-size: clamp(1rem, 1.75vw, 1.5rem);
  font-weight: 700;
  line-height: 1.25;
  word-break: keep-all;
  overflow-wrap: anywhere;
  text-wrap: balance;
}

.cloud-flight__footer {
  position: absolute;
  inset: auto 2.75% 5%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.9375rem;
}

.cloud-flight__controls {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.cloud-flight__position {
  min-width: 3.5rem;
  padding-block: 0.375rem;
  border-radius: 1rem;
  background: rgb(255 255 255 / 86%);
  font-weight: 650;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.cloud-flight__controls button {
  width: 2.75rem;
  padding-inline: 0;
  font-size: 1.25rem;
}

.cloud-flight button:disabled {
  opacity: 0.52;
  cursor: default;
}

.cloud-flight :is(button, a):focus-visible {
  outline: 3px solid #173965;
  outline-offset: 3px;
}

.cloud-flight :is(button:enabled, .cloud-flight__account):hover,
.cloud-flight__destination:is(:hover, :focus-visible) .cloud-flight__tag {
  background-color: #ffe596;
}

@media (prefers-reduced-motion: no-preference) {
  .cloud-flight:not(.is-static) .cloud-flight__destination {
    animation: cloud-flight-in 460ms var(--ylf-ease-spring) backwards;
    transition: rotate 340ms var(--ylf-ease-spring);
  }

  .cloud-flight:not(.is-static) .cloud-flight__plane {
    animation: cloud-flight-float 3.6s ease-in-out calc(var(--position) * -1s) infinite alternate;
  }

  .cloud-flight.is-paused .cloud-flight__plane {
    animation-play-state: paused;
  }

  .cloud-flight:not(.is-static) .cloud-flight__destination:is(:focus-visible, :hover) {
    rotate: 0deg;
  }
}

@keyframes cloud-flight-in {
  from {
    opacity: 0;
    transform: translate(-2.5rem, 1rem) scale(0.88);
  }
}

@keyframes cloud-flight-float {
  to {
    transform: translateY(-4px) rotate(-4deg);
  }
}

@media (min-width: 768px) and (max-width: 1023px) {
  .cloud-flight__tag {
    gap: 0.375rem;
    padding-inline: 2rem 0.625rem;
  }

  .cloud-flight__destination {
    --app-icon-size: 1.75rem;
    max-width: 28%;
  }
}

@media (max-width: 767px) {
  .cloud-flight {
    --inset: 1rem;
    height: 23rem;
  }

  .cloud-flight::before {
    background-size: auto 100%;
    background-position: 72% center;
  }

  .cloud-flight__header {
    top: 1.25rem;
  }

  .cloud-flight__header h2 {
    font-size: 1.625rem;
  }

  .cloud-flight__account {
    padding-inline: 0.65rem;
    font-size: 0.8125rem;
    top: 0.875rem;
    max-width: 45%;
  }

  .cloud-flight__trail {
    top: 12%;
    height: 78%;
  }

  .cloud-flight__destination {
    --app-icon-size: 2.5rem;
    left: 54%;
    top: 54%;
    max-width: 82%;
    min-width: min(65%, 13rem);
  }

  .cloud-flight__plane {
    width: clamp(5.5rem, 29vw, 7rem);
  }

  .cloud-flight__footer {
    font-size: 0.8125rem;
    inset: auto 2.5% 3%;
    gap: 0;
  }

  .cloud-flight__controls {
    gap: 0.125rem;
  }

  .cloud-flight__position {
    min-width: 2.75rem;
  }

  .cloud-flight__all {
    padding-inline: 0.5rem;
    gap: 0.25rem;
  }
}
</style>
