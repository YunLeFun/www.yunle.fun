<script setup lang="ts">
import { DicesIcon } from '@lucide/vue'

defineProps<{ paused: boolean }>()

const requested = shallowRef(false)
const ticketOpen = shallowRef(false)
const trigger = useTemplateRef('trigger')

function openTicket() {
  requested.value = true
  ticketOpen.value = true
}

function onTicketChange(open: boolean) {
  ticketOpen.value = open
  if (!open)
    trigger.value?.focus({ preventScroll: true })
}
</script>

<template>
  <div class="home-route">
    <button
      ref="trigger"
      class="home-launch"
      type="button"
      aria-haspopup="dialog"
      :aria-expanded="ticketOpen"
      aria-label="随心飞，随机推荐一个应用"
      @click="openTicket"
    >
      <svg
        class="home-flight"
        :class="{ 'is-paused': paused }"
        viewBox="0 0 460 182"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <!-- 飞机与虚线共用一条航线，遮罩沿着机尾揭开笔迹。 -->
          <path
            id="ylf-home-route"
            d="M4 158 C79 156 189 114 170 70 C154 34 103 60 121 94 C145 140 282 96 345 69"
            pathLength="1"
          />
          <linearGradient id="ylf-home-ink">
            <stop stop-color="white" stop-opacity="0" />
            <stop offset=".32" stop-color="white" stop-opacity=".88" />
            <stop offset="1" stop-color="white" />
          </linearGradient>
          <mask id="ylf-home-trace">
            <use class="home-flight__trace" href="#ylf-home-route" stroke="white" stroke-width="6" stroke-dasharray="1" />
          </mask>
        </defs>
        <use
          href="#ylf-home-route"
          mask="url(#ylf-home-trace)"
          stroke="url(#ylf-home-ink)"
          stroke-width="2.1"
          stroke-linecap="round"
          stroke-dasharray=".009 .012"
        />
        <g class="home-flight__plane" transform="translate(345 69)">
          <g class="home-flight__glide">
            <PaperPlane x="-20" y="-40" width="120" height="80" />
          </g>
        </g>
      </svg>
      <span class="home-launch__label">
        <DicesIcon class="size-5" aria-hidden="true" />
        随心飞
      </span>
    </button>
  </div>
  <LazyHomeFlightTicket v-if="requested" :open="ticketOpen" @update:open="onTicketChange" />
</template>

<style scoped>
.home-route {
  --flight-duration: 3s;
  --takeoff: var(--flight-duration) cubic-bezier(0.28, 0.32, 0.64, 1);
  position: absolute;
  container-type: inline-size;
  z-index: 6;
  right: 35%;
  bottom: 7.25rem;
  width: clamp(29rem, 44vw, 44rem);
  aspect-ratio: 460 / 182;
  pointer-events: none;
}

/* 焦点和点击边界跟随按钮文字。装饰航迹不截获指针，机身本身仍可点击。 */
.home-launch {
  --anchor-x: 55;
  --anchor-y: 74;
  position: absolute;
  left: calc(var(--anchor-x) * 1%);
  top: calc(var(--anchor-y) * 1%);
  translate: -50% -10%;
  padding: 0;
  outline: none;
  pointer-events: auto;
}

.home-flight {
  position: absolute;
  left: calc(50% - var(--anchor-x) * 1cqw);
  top: calc(10% - var(--anchor-y) * 1cqw * 182 / 460);
  width: 100cqw;
  max-width: none;
  pointer-events: none;
  overflow: visible;
  filter: drop-shadow(0 6px 6px rgb(19 65 120 / 22%));
}

.home-flight__glide {
  pointer-events: visiblePainted;
  cursor: pointer;
}

.home-launch__label {
  position: relative;
  display: flex;
  gap: 0.5rem;
  align-items: center;
  justify-content: center;
  min-height: 2.75rem;
  padding-inline: 1.125rem;
  rotate: -9deg;
  border: 1.5px solid rgb(255 255 255 / 90%);
  border-radius: 99rem;
  background: rgb(15 75 147 / 84%);
  box-shadow: 0 4px 14px rgb(20 67 127 / 18%);
  color: white;
  font-size: 0.9375rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  white-space: nowrap;
  pointer-events: auto;
  cursor: pointer;
}

.home-launch__label::after {
  content: '';
  position: absolute;
  top: -0.75rem;
  right: -1.25rem;
  width: 1.625rem;
  height: 1.625rem;
  background: #ffe47f;
  clip-path: polygon(
    0 0,
    12% 0,
    6% 32%,
    0 32%,
    0 0,
    64% 13%,
    75% 22%,
    35% 47%,
    28% 43%,
    64% 13%,
    0 0,
    100% 76%,
    100% 88%,
    58% 77%,
    58% 71%,
    100% 76%
  );
}

.home-launch:is(:hover, :focus-visible) .home-launch__label {
  background: #ffde75;
  color: #153453;
  border-color: #fff2bf;
}

.home-launch:focus-visible .home-launch__label {
  outline: 3px solid white;
  outline-offset: 4px;
}

@media (min-width: 768px) and (max-width: 1023px) {
  .home-route {
    right: 27%;
    width: 52vw;
  }
}

@media (max-width: 767px) {
  .home-route {
    right: 10%;
    bottom: 5rem;
    width: min(88vw, 25rem);
  }

  .home-launch {
    --anchor-x: 47;
    --anchor-y: 78;
  }

  .home-launch__label {
    padding-inline: 0.875rem;
    font-size: 0.875rem;
    rotate: -6deg;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .home-launch__label {
    transition:
      rotate 280ms var(--ylf-ease-spring),
      background 160ms,
      color 160ms;
  }

  .home-launch:is(:hover, :focus-visible) .home-launch__label {
    rotate: 0deg;
  }

  @supports (offset-path: url(#ylf-home-route)) {
    .home-flight__plane {
      /* 飞行和停靠共用路径与朝向，SVG 的 translate 只用于静态回退。 */
      transform: none;
      offset-path: url(#ylf-home-route);
      offset-distance: 100%;
      offset-anchor: 0 0;
      offset-rotate: auto 23deg;
      /* 避免把缩小的机翼缓存为位图，收尾时再切回清晰的矢量边缘。 */
      will-change: contents;
      animation: home-takeoff var(--takeoff);
    }

    .home-flight__trace {
      animation: home-trace var(--takeoff);
    }
  }
}

@media (min-width: 768px) and (prefers-reduced-motion: no-preference) {
  .home-flight__glide {
    animation: home-glide 5s ease-in-out var(--flight-duration) infinite alternate;
  }
}

.home-flight.is-paused * {
  animation-play-state: paused;
}

@keyframes home-takeoff {
  from {
    offset-distance: 0%;
    transform: scale(0.2);
    opacity: 0;
  }
  15% {
    opacity: 1;
  }
  65% {
    transform: scale(0.38);
  }
}

@keyframes home-trace {
  from {
    stroke-dashoffset: 1;
  }
}

@keyframes home-glide {
  to {
    transform: translate(6px, -4px) rotate(-4deg);
  }
}
</style>
