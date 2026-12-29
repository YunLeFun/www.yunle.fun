<script setup lang="ts">
import type { SsoExplorerApp } from '~/types/app-explorer'
import AppProductIcon from '~/components/apps/AppProductIcon.vue'

defineProps<{ app: SsoExplorerApp, index: number }>()

// 同一张纸雕图的四个象限，应用卡片和推荐票使用相同的风景。
const landscapes = ['left top', 'right top', 'left bottom', 'right bottom']
</script>

<template>
  <span class="destination-art" aria-hidden="true" :style="{ '--landscape': landscapes[index % 4] }">
    <AppProductIcon :app="app" class="destination-art__icon" />
    <svg class="destination-art__edge" viewBox="0 0 320 42" preserveAspectRatio="none" fill="currentColor">
      <path d="M0 0Q16 2 24 14Q54 -11 84 17Q111 12 127 30Q157 17 181 32Q206 17 227 25Q243 7 269 14Q298 -2 320 9V42H0Z" opacity=".55" />
      <path d="M0 19Q15 4 38 16Q71 1 90 23Q117 15 134 35Q154 26 173 36Q206 16 235 32Q248 13 268 19Q294 -1 320 24V42H0Z" />
    </svg>
  </span>
</template>

<style scoped>
.destination-art {
  --app-icon-size: clamp(3.75rem, 5vw, 4.75rem);
  position: relative;
  display: grid;
  width: 100%;
  aspect-ratio: 3 / 2;
  place-items: center;
  isolation: isolate;
  overflow: hidden;
  color: var(--destination-paper, var(--ui-bg));
  background: var(--cloud-sky-horizon);
}

.destination-art::before {
  position: absolute;
  inset: 0;
  z-index: -1;
  content: '';
  background: url('~/assets/art/cloud-destinations.webp') var(--landscape) / 201% 201% no-repeat;
}

.dark .destination-art::before {
  filter: brightness(0.68) saturate(0.82);
}

.destination-art__icon {
  margin-bottom: 12%;
  box-shadow:
    0 6px 12px -4px rgb(17 60 103 / 30%),
    0 0 0 3px rgb(255 255 255 / 66%);
  rotate: -5deg;
}

.destination-art__edge {
  position: absolute;
  inset: auto 0 -1px;
  width: 100%;
}

@media (prefers-reduced-motion: no-preference) {
  .destination-art::before,
  .destination-art__icon {
    transition: transform 420ms var(--ylf-ease-spring);
  }

  a:is(:hover, :focus-visible) .destination-art::before {
    transform: scale(1.04);
  }

  a:is(:hover, :focus-visible) .destination-art__icon {
    transform: translateY(-5px) rotate(5deg);
  }
}
</style>
