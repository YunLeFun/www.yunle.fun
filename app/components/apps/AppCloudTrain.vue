<script setup lang="ts">
import type { SsoAccountState, SsoExplorerApp } from '~/types/app-explorer'
import AppProductIcon from './AppProductIcon.vue'

const props = withDefaults(defineProps<{
  apps: SsoExplorerApp[]
  account: SsoAccountState
  reducedMotion?: boolean
}>(), { reducedMotion: false })
defineEmits<{ scrollToGrid: [] }>()

const station = shallowRef(0)
const wide = useMediaQuery('(min-width: 768px)')
const mounted = useMounted()
// 服务端和 hydration 首帧都先呈现一节车厢，再按真实视口展开。
const carriageCount = computed(() => mounted.value && wide.value ? 3 : 1)
const stationCount = computed(() => Math.ceil(props.apps.length / carriageCount.value))
const carriages = computed(() => props.apps.slice(station.value * carriageCount.value, (station.value + 1) * carriageCount.value))
const host = useTemplateRef('host')
const hovered = shallowRef(false)
const focused = shallowRef(false)
const paused = shallowRef(false)
const inView = shallowRef(false)
const visibility = useDocumentVisibility()
const running = computed(() => !props.reducedMotion && !paused.value && !hovered.value && !focused.value && inView.value && visibility.value === 'visible')

useIntersectionObserver(host, ([entry]) => {
  inView.value = Boolean(entry?.isIntersecting)
}, { threshold: 0.15 })

function move(direction: number) {
  if (stationCount.value)
    station.value = (station.value + direction + stationCount.value) % stationCount.value
}

const { pause: pauseTimer, resume: resumeTimer } = useIntervalFn(() => move(1), 6500, { immediate: false })
watch([running, stationCount], ([run, count]) => {
  if (run && count > 1)
    resumeTimer()
  else
    pauseTimer()
}, { immediate: true })
watch(carriageCount, () => {
  station.value = 0
})
watch(stationCount, (count) => {
  station.value = Math.min(station.value, Math.max(0, count - 1))
})

function leaveFocus(event: FocusEvent) {
  focused.value = Boolean(host.value?.contains(event.relatedTarget as Node | null))
}
</script>

<template>
  <section
    ref="host"
    class="cloud-train"
    :class="{ 'is-paused': !inView || reducedMotion }"
    aria-label="云海列车，发现统一账号应用"
    aria-roledescription="轮播"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
    @focusin="focused = true"
    @focusout="leaveFocus"
  >
    <div class="cloud-train__view">
      <!-- 站台链接与纯 CSS/SVG 铁轨斜率、悬索桥及雾气共享同一坐标系。 -->
      <div class="cloud-train__viaduct" aria-hidden="true">
        <svg class="cloud-train__viaduct-svg" viewBox="0 0 2560 150" preserveAspectRatio="none">
          <defs>
            <linearGradient id="ylf-train-pier-fade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="currentColor" />
              <stop offset="0.68" stop-color="currentColor" />
              <stop offset="1" stop-color="currentColor" stop-opacity="0" />
            </linearGradient>
            <g id="ylf-train-viaduct-span">
              <rect x="318" y="0" width="4" height="150" fill="url(#ylf-train-pier-fade)" />
              <path
                d="M0 57 Q160 57 320 2 Q480 57 640 57"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
              />
              <path
                d="M0 57V65 M40 56.1V65 M80 53.6V65 M120 49.3V65 M160 43.3V65 M200 35.5V65 M240 26.1V65 M280 14.9V65 M360 14.9V65 M400 26.1V65 M440 35.5V65 M480 43.3V65 M520 49.3V65 M560 53.6V65 M600 56.1V65"
                fill="none"
                stroke="currentColor"
                stroke-width="1"
                stroke-opacity="0.52"
              />
              <rect x="0" y="64" width="640" height="3" fill="currentColor" />
            </g>
          </defs>
          <use href="#ylf-train-viaduct-span" x="0" />
          <use href="#ylf-train-viaduct-span" x="640" />
          <use href="#ylf-train-viaduct-span" x="1280" />
          <use href="#ylf-train-viaduct-span" x="1920" />
        </svg>
      </div>

      <div class="cloud-train__bounds">
        <div class="cloud-train__consist" :aria-live="running ? 'off' : 'polite'">
          <a
            v-for="app in carriages"
            :key="app.appId"
            class="cloud-train__carriage"
            :href="app.origin"
            :title="`${app.name} · ${app.description}`"
            target="_blank"
            rel="noopener noreferrer"
            :data-app-id="app.appId"
          >
            <span class="cloud-train__plate">
              <AppProductIcon :app="app" class="cloud-train__badge" />
              <span class="cloud-train__name">{{ app.name }}</span>
            </span>
            <span class="sr-only">，{{ app.description }}，在新标签页打开</span>
          </a>

          <span class="cloud-train__engine" aria-hidden="true">
            <span class="cloud-train__steam">
              <span v-for="n in 5" :key="n" class="cloud-train__puff" :style="{ '--puff-delay': `${(n - 1) * -0.64}s` }" />
            </span>
          </span>

          <div class="cloud-train__fog" aria-hidden="true">
            <span class="cloud-train__fog-strip cloud-train__fog-strip--a" />
            <span class="cloud-train__fog-strip cloud-train__fog-strip--b" />
          </div>
        </div>
      </div>

      <div class="cloud-train__fg-wrap" aria-hidden="true">
        <svg class="cloud-train__fg-svg" viewBox="0 0 1600 110" preserveAspectRatio="none">
          <path
            class="cloud-train__fg-lit"
            d="M0 42 C29.7 37.9 55.3 30.4 85 26 C116.5 21.3 143.5 14 175 16 C208.3 18.2 236.8 31.7 270 38 C303.3 44.3 331.8 54.5 365 52 C396.5 49.6 423.5 31 455 24 C486.5 17 513.5 10 545 12 C578.3 14.2 606.8 29.4 640 36 C669.8 42 695.3 46.9 725 48 C751.3 49 773.8 45.6 800 42 C829.8 37.9 855.3 30.4 885 26 C916.5 21.3 943.5 14 975 16 C1008.3 18.2 1036.8 31.7 1070 38 C1103.3 44.3 1131.8 54.5 1165 52 C1196.5 49.6 1223.5 31 1255 24 C1286.5 17 1313.5 10 1345 12 C1378.3 14.2 1406.8 29.4 1440 36 C1469.8 42 1495.3 46.9 1525 48 C1551.3 49 1573.8 45.6 1600 42 L1600 84 C1575.5 83.4 1554.5 88.7 1530 88 C1502 87.3 1478 79.1 1450 80 C1411.5 81.2 1378.5 93.7 1340 94 C1301.5 94.3 1268.5 81.8 1230 82 C1191.5 82.2 1158.5 95.3 1120 95 C1081.5 94.7 1048.5 80.5 1010 80 C971.5 79.5 938.5 91.3 900 92 C865 92.7 835 84.8 800 84 C775.5 83.4 754.5 88.7 730 88 C702 87.3 678 79.1 650 80 C611.5 81.2 578.5 93.7 540 94 C501.5 94.3 468.5 81.8 430 82 C391.5 82.2 358.5 95.3 320 95 C281.5 94.7 248.5 80.5 210 80 C171.5 79.5 138.5 91.3 100 92 C65 92.7 35 84.8 0 84 Z"
          />
          <path
            class="cloud-train__fg-shade"
            d="M0 51 C29.7 45.4 55.3 38.1 85 35 C116.5 31.8 143.5 29.6 175 33 C208.3 36.6 236.8 50.1 270 55 C303.3 59.9 331.8 65 365 61 C396.5 57.3 423.5 38.6 455 33 C486.5 27.4 513.5 25.6 545 29 C578.3 32.6 606.8 46.4 640 53 C669.8 59 695.3 65.4 725 65 C751.3 64.7 773.8 55.9 800 51 C829.8 45.4 855.3 38.1 885 35 C916.5 31.8 943.5 29.6 975 33 C1008.3 36.6 1036.8 50.1 1070 55 C1103.3 59.9 1131.8 65 1165 61 C1196.5 57.3 1223.5 38.6 1255 33 C1286.5 27.4 1313.5 25.6 1345 29 C1378.3 32.6 1406.8 46.4 1440 53 C1469.8 59 1495.3 65.4 1525 65 C1551.3 64.7 1573.8 55.9 1600 51 L1600 82 C1575.5 81.6 1554.5 86.8 1530 86 C1502 85.1 1478 76.3 1450 77 C1411.5 78 1378.5 90.7 1340 91 C1301.5 91.3 1268.5 78.7 1230 79 C1191.5 79.3 1158.5 93.2 1120 93 C1081.5 92.8 1048.5 78.7 1010 78 C971.5 77.3 938.5 88.3 900 89 C865 89.7 835 82.6 800 82 C775.5 81.6 754.5 86.8 730 86 C702 85.1 678 76.3 650 77 C611.5 78 578.5 90.7 540 91 C501.5 91.3 468.5 78.7 430 79 C391.5 79.3 358.5 93.2 320 93 C281.5 92.8 248.5 78.7 210 78 C171.5 77.3 138.5 88.3 100 89 C65 89.7 35 82.6 0 82 Z"
          />
          <path
            class="cloud-train__fg-deep"
            d="M0 64 C28.9 58.2 56.1 50.6 85 48 C115.6 45.2 144.4 44.4 175 48 C207.3 51.8 237.7 65.6 270 70 C302.3 74.4 332.7 78.2 365 74 C395.6 70 424.4 51.1 455 46 C485.6 40.9 514.4 40.4 545 44 C577.3 47.8 607.7 61.5 640 68 C668.9 73.8 696.1 80.7 725 80 C750.5 79.4 774.5 69.1 800 64 C828.9 58.2 856.1 50.6 885 48 C915.6 45.2 944.4 44.4 975 48 C1007.3 51.8 1037.7 65.6 1070 70 C1102.3 74.4 1132.7 78.2 1165 74 C1195.6 70 1224.4 51.1 1255 46 C1285.6 40.9 1314.4 40.4 1345 44 C1377.3 47.8 1407.7 61.5 1440 68 C1468.9 73.8 1496.1 80.7 1525 80 C1550.5 79.4 1574.5 69.1 1600 64 L1600 78 C1576.2 77.6 1553.8 82.8 1530 82 C1502.8 81.1 1477.2 72.3 1450 73 C1412.6 74 1377.4 86.7 1340 87 C1302.6 87.3 1267.4 74.7 1230 75 C1192.6 75.3 1157.4 89.2 1120 89 C1082.6 88.8 1047.4 74.7 1010 74 C972.6 73.3 937.4 84.3 900 85 C866 85.6 834 78.6 800 78 C776.2 77.6 753.8 82.8 730 82 C702.8 81.1 677.2 72.3 650 73 C612.6 74 577.4 86.7 540 87 C502.6 87.3 467.4 74.7 430 75 C392.6 75.3 357.4 89.2 320 89 C282.6 88.8 247.4 74.7 210 74 C172.6 73.3 137.4 84.3 100 85 C66 85.6 34 78.6 0 78 Z"
          />
        </svg>
      </div>
    </div>

    <footer class="cloud-train__footer">
      <div class="cloud-train__controls" role="group" aria-label="列车轮播控制">
        <button type="button" aria-label="上一班应用" :disabled="stationCount < 2" @click="move(-1)">
          <Icon name="i-lucide-chevron-left" />
        </button>
        <span class="cloud-train__position">{{ station + 1 }} / {{ stationCount || 1 }}</span>
        <button type="button" aria-label="下一班应用" :disabled="stationCount < 2" @click="move(1)">
          <Icon name="i-lucide-chevron-right" />
        </button>
        <button v-if="!reducedMotion && stationCount > 1" type="button" :aria-label="paused ? '播放列车轮播' : '暂停列车轮播'" :aria-pressed="paused" @click="paused = !paused">
          <Icon :name="paused ? 'i-lucide-play' : 'i-lucide-pause'" />
        </button>
      </div>
      <div class="cloud-train__links">
        <NuxtLink :to="account.to" class="cloud-train__ticket">
          <Icon name="i-lucide-ticket" aria-hidden="true" />
          <span>{{ account.status === 'authenticated' ? account.displayName : '统一账号' }}</span>
        </NuxtLink>
        <button class="cloud-train__all" type="button" @click="$emit('scrollToGrid')">
          浏览全部应用 <Icon name="i-lucide-arrow-down" aria-hidden="true" />
        </button>
      </div>
    </footer>
  </section>
</template>

<style scoped>
.cloud-train {
  --pitch: clamp(7.7rem, 9vw, 8.5rem);
  color: var(--ui-text);
}
.cloud-train__view {
  position: relative;
  height: clamp(11.5rem, 16vw, 14rem);
}
.cloud-train__bounds {
  position: absolute;
  z-index: 1;
  top: 50%;
  left: 56%;
  width: max-content;
  transform: translate(-50%, -50%);
}
.cloud-train__consist {
  position: relative;
  display: flex;
  /* 铁轨斜率与云端航线保持 2 度上扬，车身与站牌链接共享同一参考系。 */
  transform: skewY(-2deg);
  transform-origin: center bottom;
}
.cloud-train__viaduct {
  position: absolute;
  z-index: 0;
  top: calc(50% - 0.43125 * var(--pitch));
  left: 56%;
  width: 210vw;
  height: calc(1.5 * var(--pitch));
  overflow: hidden;
  mask-image: linear-gradient(to bottom, #000 48%, transparent 72%);
  pointer-events: none;
  color: color-mix(in srgb, var(--cloud-rail) 85%, var(--cloud-deep));
  opacity: 0.86;
  transform: translateX(-50%) skewY(-2deg);
  transform-origin: center calc(0.65 * var(--pitch));
}
.cloud-train__viaduct-svg {
  position: absolute;
  top: 0;
  left: calc(50% - 9.6 * var(--pitch));
  width: calc(25.6 * var(--pitch));
  height: 100%;
  max-width: none;
  display: block;
  will-change: transform;
  animation: cloud-train-viaduct 60s linear infinite;
}
.cloud-train__carriage,
.cloud-train__engine {
  position: relative;
  width: var(--pitch);
  aspect-ratio: 128 / 56;
}
.cloud-train__carriage:focus-visible {
  position: relative;
  z-index: 3;
}
/* 车身保持不透明，防止后方悬索桥索与雾气透出车身。 */
.cloud-train__carriage::before,
.cloud-train__engine::before {
  position: absolute;
  inset: 0;
  content: '';
  background: url('~/assets/art/cloud-train.svg') 0 0 / 200% 100%;
  opacity: 1;
}
.cloud-train__engine::before {
  background-position: right;
}
.cloud-train__steam {
  /* 从烟囱上方到介绍文字之间逐渐消散，静态和动态的蒸汽共用这段空间。 */
  --steam-rise: 4rem;
  position: absolute;
  z-index: 1;
  top: calc(10% - var(--steam-rise));
  left: calc(64% - 2 * var(--pitch));
  width: calc(2.5 * var(--pitch));
  height: calc(var(--steam-rise) + 2rem);
  mask-image: linear-gradient(transparent, #000 calc(var(--steam-rise) * 0.7));
  pointer-events: none;
}
.cloud-train__puff {
  position: absolute;
  top: var(--steam-rise);
  left: calc(2 * var(--pitch));
  width: calc(0.34 * var(--pitch));
  height: calc(0.34 * var(--pitch));
  border-radius: 50%;
  background: radial-gradient(circle, var(--cloud-light) 0 35%, transparent 70%);
  opacity: 0;
  will-change: transform, opacity;
  animation: cloud-train-steam 3.2s ease-out var(--puff-delay) infinite;
}
.cloud-train__fog {
  position: absolute;
  z-index: 1;
  inset: 52% -16% -25%;
  mask-image: linear-gradient(to bottom, black 48%, transparent);
  overflow: hidden;
  pointer-events: none;
}
.cloud-train__fog-strip {
  position: absolute;
  inset: 0 auto 0 0;
  width: 200%;
  will-change: transform;
}
.cloud-train__fog-strip--a {
  opacity: 0.48;
  background:
    radial-gradient(ellipse 14% 48% at 10% 68%, color-mix(in srgb, var(--cloud-light) 74%, transparent), transparent),
    radial-gradient(
      ellipse 16% 52% at 34% 62%,
      color-mix(in srgb, var(--cloud-shade) 62%, var(--cloud-light)),
      transparent
    ),
    radial-gradient(ellipse 15% 44% at 60% 68%, color-mix(in srgb, var(--cloud-light) 74%, transparent), transparent),
    radial-gradient(
      ellipse 16% 52% at 84% 62%,
      color-mix(in srgb, var(--cloud-shade) 62%, var(--cloud-light)),
      transparent
    );
  animation: cloud-train-fog-left 28s linear infinite;
}
.cloud-train__fog-strip--b {
  opacity: 0.36;
  background:
    radial-gradient(ellipse 16% 42% at 18% 72%, color-mix(in srgb, var(--cloud-shade) 72%, transparent), transparent),
    radial-gradient(ellipse 14% 46% at 44% 66%, color-mix(in srgb, var(--cloud-light) 68%, transparent), transparent),
    radial-gradient(ellipse 16% 42% at 68% 72%, color-mix(in srgb, var(--cloud-shade) 72%, transparent), transparent),
    radial-gradient(ellipse 14% 46% at 94% 66%, color-mix(in srgb, var(--cloud-light) 68%, transparent), transparent);
  animation: cloud-train-fog-right 41s linear infinite;
}
.cloud-train__fg-wrap {
  position: absolute;
  z-index: 2;
  inset: auto -55vw 0.15rem;
  height: clamp(3.2rem, 5.2vw, 4.4rem);
  overflow: hidden;
  pointer-events: none;
}
.cloud-train__fg-svg {
  width: 200%;
  height: 100%;
  max-width: none;
  display: block;
  will-change: transform;
  animation: cloud-train-fg-drift 83s linear infinite;
}
.cloud-train__fg-lit {
  fill: color-mix(in srgb, var(--cloud-light) 92%, var(--cloud-sky-horizon));
}
.cloud-train__fg-shade {
  fill: color-mix(in srgb, var(--cloud-shade) 92%, var(--cloud-sky-horizon));
}
.cloud-train__fg-deep {
  fill: color-mix(in srgb, var(--cloud-deep) 88%, var(--cloud-sky-horizon));
}
/* 车厢铭牌做成带齿孔的纸质车票牌，与纸雕车厢及会员通行证呼应。 */
.cloud-train__plate {
  position: absolute;
  z-index: 2;
  inset-inline: 10%;
  top: 68%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.25em;
  padding: 0.14rem 0.45rem;
  border: 1px solid color-mix(in srgb, #8c6e46 38%, transparent);
  border-radius: 0.25rem;
  transform: translateY(-50%);
  background: #fbf4e2;
  color: #1d3548;
  font-family: var(--ylf-font-body);
  font-size: 0.75rem;
  font-weight: 650;
  line-height: 1.15;
  transition:
    background-color var(--ylf-duration-fast) var(--ylf-ease-standard),
    transform var(--ylf-duration-fast) var(--ylf-ease-standard);
  -webkit-mask-image:
    radial-gradient(circle at 0 50%, transparent 2.5px, #000 3px),
    radial-gradient(circle at 100% 50%, transparent 2.5px, #000 3px);
  mask-image:
    radial-gradient(circle at 0 50%, transparent 2.5px, #000 3px),
    radial-gradient(circle at 100% 50%, transparent 2.5px, #000 3px);
  -webkit-mask-composite: source-in;
  mask-composite: intersect;
}
.dark .cloud-train__plate,
:root[data-sky-phase='night'] .cloud-train__plate {
  background: #e8dec6;
}
.cloud-train__plate .cloud-train__badge {
  --app-icon-size: 1.05em;
  font-size: inherit;
  box-shadow: none;
  border-radius: 2px;
  background: transparent;
  text-shadow: none;
}
.cloud-train__plate .cloud-train__badge::after {
  border: 0;
}
.cloud-train__name {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.cloud-train__carriage:is(:hover, :focus-visible) .cloud-train__plate {
  background: #ffffff;
  transform: translateY(calc(-50% - 1.5px));
}
.cloud-train__carriage:is(:hover, :focus-visible) .cloud-train__name {
  color: #0b4a7a;
}
.cloud-train :is(button, a):focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 3px;
  border-radius: 3px;
}
.cloud-train__footer,
.cloud-train__controls,
.cloud-train__links,
.cloud-train__links > * {
  display: flex;
  align-items: center;
}
.cloud-train__footer {
  position: relative;
  z-index: 3;
  justify-content: space-between;
  gap: 0.5rem;
  color: var(--ui-text-highlighted);
  font-size: 0.8125rem;
  white-space: nowrap;
}
.cloud-train__footer :deep(svg) {
  width: 1.0625rem;
  height: 1.0625rem;
  flex-shrink: 0;
}
.cloud-train__controls,
.cloud-train__all {
  flex: none;
}
.cloud-train__links,
.cloud-train__ticket {
  min-width: 0;
}
.cloud-train__ticket span {
  display: block;
  max-width: 14em;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cloud-train__controls button,
.cloud-train__links > * {
  min-height: 44px;
  justify-content: center;
}
.cloud-train__links {
  gap: clamp(0.8rem, 2vw, 2rem);
}
.cloud-train__links > * {
  gap: 0.45rem;
}
.cloud-train__controls button {
  display: grid;
  min-width: 44px;
  place-items: center;
}
.cloud-train__controls button:is(:hover, :focus-visible) {
  color: var(--ui-primary);
}
.cloud-train__controls button:disabled {
  opacity: 0.4;
}
.cloud-train__links > :hover {
  text-decoration: underline;
}
.cloud-train__position {
  font-variant-numeric: tabular-nums;
  width: 4.1em;
  text-align: center;
}
.cloud-train.is-paused *,
.cloud-train.is-paused *::before,
.cloud-train.is-paused *::after {
  animation-play-state: paused !important;
}
@keyframes cloud-train-viaduct {
  to {
    transform: translate3d(calc(-6.4 * var(--pitch)), 0, 0);
  }
}
@keyframes cloud-train-steam {
  0% {
    opacity: 0;
    transform: translate3d(-50%, -50%, 0) scale(0.4);
  }
  15% {
    opacity: 0.72;
  }
  100% {
    opacity: 0;
    transform: translate3d(calc(-50% - 1.55 * var(--pitch)), calc(-50% - 0.85 * var(--pitch)), 0) scale(2.35);
  }
}
@keyframes cloud-train-fog-left {
  to {
    transform: translate3d(-50%, 0, 0);
  }
}
@keyframes cloud-train-fog-right {
  from {
    transform: translate3d(-50%, 0, 0);
  }
  to {
    transform: translate3d(0, 0, 0);
  }
}
@keyframes cloud-train-fg-drift {
  to {
    transform: translate3d(-50%, 0, 0);
  }
}
@media (max-width: 767px) {
  .cloud-train {
    --pitch: 7.8rem;
  }
  .cloud-train__bounds,
  .cloud-train__viaduct {
    left: 50%;
  }
  .cloud-train__view {
    height: 10rem;
  }
  .cloud-train__steam {
    --steam-rise: 3.25rem;
  }
  .cloud-train__fg-wrap {
    height: 3rem;
  }
  .cloud-train__links .cloud-train__all {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .cloud-train *,
  .cloud-train *::before,
  .cloud-train *::after {
    animation: none !important;
    transition: none !important;
  }
  .cloud-train__viaduct-svg,
  .cloud-train__puff,
  .cloud-train__fog-strip,
  .cloud-train__fg-svg {
    will-change: auto;
  }
  .cloud-train__puff:nth-child(n + 3) {
    display: none;
  }
  .cloud-train__puff:nth-child(1) {
    opacity: 0.45;
    transform: translate3d(calc(-50% - 0.35 * var(--pitch)), calc(-50% - 0.22 * var(--pitch)), 0) scale(0.95);
  }
  .cloud-train__puff:nth-child(2) {
    opacity: 0.32;
    transform: translate3d(calc(-50% - 0.9 * var(--pitch)), calc(-50% - 0.52 * var(--pitch)), 0) scale(1.55);
  }
  .cloud-train__fog-strip--a {
    opacity: 0.45;
  }
}
</style>
