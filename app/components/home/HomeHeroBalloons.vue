<script setup lang="ts">
import { appIcons } from '~/config/app-icons'

interface Balloon {
  appId: string
  name: string
  href: string
}

withDefaults(defineProps<{
  balloons: readonly Balloon[]
  paused?: boolean
}>(), {
  paused: false,
})

// 每只气球有自己的位置、深度与摆动节奏，给文案、主云和航线留出空间。
const layout = [
  { x: 53, y: 14, depth: 0.55, duration: 6.4, delay: -1.2, size: 5.4, color: '#5ea3e7' },
  { x: 77, y: 14, depth: 0.35, duration: 7.2, delay: -3.4, size: 4.1, color: '#f59697' },
  { x: 93, y: 16, depth: 0.5, duration: 5.8, delay: -0.4, size: 5.6, color: '#74bfa9' },
  { x: 72, y: 53, depth: 0.9, duration: 6.8, delay: -2.6, size: 5.2, color: '#609de2' },
  { x: 49, y: 42, depth: 0.7, duration: 7.6, delay: -4.8, size: 3.6, color: '#ad99dd' },
]
</script>

<template>
  <ul class="home-hero-balloons" :class="{ 'is-paused': paused }" aria-label="漂在云上的应用">
    <li
      v-for="(balloon, index) in balloons.slice(0, layout.length)"
      :key="balloon.appId"
      class="home-hero-balloons__item"
      :style="{
        '--x': `${layout[index]!.x}%`,
        '--y': `${layout[index]!.y}%`,
        '--depth': layout[index]!.depth,
        '--bob-duration': `${layout[index]!.duration}s`,
        '--bob-delay': `${layout[index]!.delay}s`,
        '--size': layout[index]!.size,
        '--silk': layout[index]!.color,
        '--enter-delay': `${270 + index * 110}ms`,
      }"
    >
      <a
        :href="balloon.href"
        :aria-label="`${balloon.name}，在新标签页打开`"
        target="_blank"
        rel="noopener noreferrer"
        class="home-hero-balloons__link"
      >
        <svg class="home-hero-balloons__bubble" viewBox="0 0 86 98" fill="none" aria-hidden="true">
          <path d="M20 60L27 95M66 60L59 95M43 67V95" stroke="#ffe4a7" stroke-width="2.5" />
          <path d="M43 2C-5 2-12 47 28 73Q43 78 58 73C98 47 91 2 43 2Z" fill="#fff8e9" stroke="#fff" stroke-width="2" />
          <path d="M43 2C-6 6 8 50 31 74L38 75C21 41 23 2 43 2ZM43 2C92 6 78 50 55 74L48 75C65 41 63 2 43 2Z" fill="var(--silk)" />
          <path d="M43 2C27 4 34 51 41 75H45C52 51 59 4 43 2Z" fill="var(--silk)" />
          <path d="M43 2C15 3 10 29 33 74L37 75C14 27 21 3 43 2ZM43 2C67 5 66 43 50 75L54 74C75 35 66 3 43 2Z" fill="white" opacity=".35" />
          <path d="M59 5C19 -4 7 42 42 76L28 73C-12 46 -2 -10 59 5Z" fill="#30487d" opacity=".13" />
          <path d="M28 73Q43 78 58 73L56 78Q43 82 30 78Z" fill="#ffda8a" />
        </svg>
        <span class="home-hero-balloons__basket">
          <img :src="appIcons[balloon.appId]" alt="" width="48" height="48" loading="lazy" fetchpriority="low" decoding="async">
        </span>
        <span class="home-hero-balloons__label">
          {{ balloon.name }}
          <Icon name="i-lucide-arrow-up-right" aria-hidden="true" />
        </span>
      </a>
    </li>
  </ul>
</template>

<style scoped>
.home-hero-balloons {
  position: absolute;
  inset: 0;
  z-index: 3;
  pointer-events: none;
}

.home-hero-balloons__item {
  position: absolute;
  top: var(--y);
  left: var(--x);
  width: calc(var(--size) * clamp(0.75rem, 1.1vw, 1.0625rem));
  margin-left: calc(var(--size) * clamp(0.75rem, 1.1vw, 1.0625rem) / -2);
  translate: calc(var(--px, 0) * var(--depth) * var(--ylf-parallax-mouse-x))
    calc(var(--py, 0) * var(--depth) * var(--ylf-parallax-mouse-y) - var(--scroll, 0) * var(--depth) * 0.18px);
  transition: translate var(--ylf-parallax-settle) var(--ylf-ease-standard);
  animation: home-balloon-enter 1200ms var(--ylf-ease-spring) var(--enter-delay) backwards;
}

.home-hero-balloons__link {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  pointer-events: auto;
  transform-origin: 50% 100%;
  animation: home-balloon-bob var(--bob-duration) ease-in-out var(--bob-delay) infinite;
  -webkit-tap-highlight-color: transparent;
}

.home-hero-balloons__bubble {
  width: 100%;
  overflow: visible;
  filter: drop-shadow(-3px 5px 5px rgb(21 56 112 / 22%));
  transform-origin: 50% 100%;
  transition:
    transform 360ms var(--ylf-ease-spring),
    scale 200ms var(--ylf-ease-spring);
}

.home-hero-balloons__basket {
  position: relative;
  width: 55%;
  margin-top: -7%;
  padding: 7%;
  border-radius: 28%;
  background: linear-gradient(135deg, white, #fff5de);
  box-shadow:
    inset 0 0 0 2px #ffdf9b,
    -3px 5px 6px rgb(25 59 121 / 23%);
}

.home-hero-balloons__basket img {
  width: 100%;
  border-radius: 24%;
}

.home-hero-balloons__label {
  position: absolute;
  top: calc(100% + 0.4rem);
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  padding: 0.28rem 0.65rem;
  border: 1px solid var(--ui-border-muted);
  border-radius: var(--ylf-radius-sm);
  background: var(--ui-bg-elevated);
  box-shadow: var(--ylf-paper-card-shadow);
  color: var(--ui-text-highlighted);
  font-size: 0.75rem;
  font-weight: 650;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  transform: translateY(-6px) scale(0.85);
  transition:
    opacity 150ms,
    transform 260ms var(--ylf-ease-spring);
}

.home-hero-balloons__link:hover .home-hero-balloons__bubble,
.home-hero-balloons__link:focus-visible .home-hero-balloons__bubble {
  transform: scale(1.09) rotate(-4deg);
}

.home-hero-balloons__link:active .home-hero-balloons__bubble {
  scale: 1.08 0.86;
}

.home-hero-balloons__link:is(:hover, :focus-visible) .home-hero-balloons__label {
  opacity: 1;
  transform: none;
}

.home-hero-balloons.is-paused .home-hero-balloons__link,
.home-hero-balloons__link:is(:hover, :focus-visible) {
  animation-play-state: paused;
}

.home-hero-balloons__link:focus-visible {
  outline: 2px solid white;
  outline-offset: 4px;
  border-radius: 45%;
}

@keyframes home-balloon-bob {
  0%,
  100% {
    transform: translateY(0) rotate(-3deg);
  }
  50% {
    transform: translateY(-10px) rotate(3deg);
  }
}

@keyframes home-balloon-enter {
  from {
    opacity: 0;
    transform: translateY(65px) scale(0.72);
  }
}

@media (min-width: 768px) and (max-width: 1023px) {
  .home-hero-balloons__item:first-child {
    left: 58%;
    top: 12%;
    width: 3.25rem;
    margin-left: -1.625rem;
  }

  .home-hero-balloons__item:nth-child(3) {
    left: 93%;
    top: 16%;
    width: 3.5rem;
    margin-left: -1.75rem;
  }

  .home-hero-balloons__item:nth-child(5) {
    display: none;
  }

  .home-hero-balloons__item:nth-child(4) {
    left: 82%;
    top: 54%;
  }
}

@media (max-width: 767px) {
  .home-hero-balloons__item {
    top: 5rem;
    left: 20%;
    width: 3.25rem;
    margin-left: -1.625rem;
  }

  .home-hero-balloons__item:nth-child(2) {
    top: 4.75rem;
    left: 44%;
    width: 2.75rem;
    margin-left: -1.375rem;
  }

  .home-hero-balloons__item:nth-child(n + 3),
  .home-hero-balloons__label {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-hero-balloons__item,
  .home-hero-balloons__link {
    animation: none;
  }

  .home-hero-balloons__bubble,
  .home-hero-balloons__label {
    transition: none;
    transform: none !important;
    scale: none !important;
  }
}
</style>
