<script setup lang="ts">
import { useId } from 'vue'

defineProps<{
  /** 单独展示四芒星时，将视口中心对准星形中心 (16, 12.5)。 */
  starOnly?: boolean
}>()

const gradientId = `member-cloud-${useId()}`
</script>

<template>
  <svg
    class="member-cloud pointer-events-none shrink-0 overflow-visible"
    :class="{ 'member-cloud--star': starOnly }"
    :viewBox="starOnly ? '8 4.5 16 16' : '0 0 32 24'"
    aria-hidden="true"
  >
    <defs>
      <linearGradient :id="gradientId" x1=".77" y1="0" x2=".2" y2="1">
        <stop stop-color="var(--member-light)" />
        <stop offset=".47" stop-color="var(--member-mid)" />
        <stop offset="1" stop-color="var(--member-base)" />
      </linearGradient>
    </defs>
    <template v-if="!starOnly">
      <path
        d="M8 23a8 8 0 0 1 0-16 8.12 8.12 0 0 1 16 0 8 8 0 0 1 0 16Z"
        :fill="`url(#${gradientId})`"
        stroke="var(--member-outline, none)"
        stroke-width="4"
        stroke-linejoin="round"
        paint-order="stroke"
      />
      <path d="M0 15c1 4 4.5 5.5 8 5.5h16c3.5 0 7-1.5 8-5.5a8 8 0 0 1-8 8H8a8 8 0 0 1-8-8Z" fill="#32105c" opacity=".24" />
      <path
        d="M14.6 2.2a6.3 6.3 0 0 1 6.5 2.55"
        fill="none" stroke="white" stroke-width="1.5" stroke-linecap="round" opacity=".58"
      />
    </template>
    <path
      class="member-cloud__star"
      d="M15.1 6.1c.28-.92 1.52-.92 1.8 0 1.05 3.48 2.02 4.44 5.5 5.5.93.28.93 1.52 0 1.8-3.48 1.06-4.45 2.02-5.5 5.5-.28.92-1.52.92-1.8 0-1.05-3.48-2.02-4.44-5.5-5.5-.93-.28-.93-1.52 0-1.8 3.48-1.06 4.45-2.02 5.5-5.5Z"
      :fill="starOnly ? `url(#${gradientId})` : 'var(--member-star)'"
    />
    <path
      v-if="!starOnly"
      class="member-cloud__spark"
      d="M29-6Q30-2.5 33.5-1.5 30-.5 29 3 28-.5 24.5-1.5 28-2.5 29-6Z"
      fill="var(--member-spark)"
    />
  </svg>
</template>

<style scoped>
.member-cloud--star {
  --member-light: var(--member-label-light);
  --member-mid: var(--member-label-mid);
  --member-base: var(--member-label-base);
}

.member-cloud__star,
.member-cloud__spark {
  transform-box: fill-box;
  transform-origin: center;
}
.member-cloud__spark {
  opacity: 0;
}

/* 两处标记共用触发范围和节奏，仅移动图形，文字与命中区保持不动。 */
@media (prefers-reduced-motion: no-preference) {
  .member-cloud,
  .member-cloud__star {
    transition: transform var(--ylf-duration-normal) var(--ylf-ease-standard);
  }
}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  :is(.member-avatar, .member-badge, a, button):is(:hover, :focus-visible, :has(:focus-visible)) {
    .member-cloud:not(.member-cloud--star) {
      transform: translate(4%, -9%) rotate(-9deg) scale(1.11);
      transition: transform var(--ylf-duration-slow) var(--ylf-ease-spring);
    }
    .member-cloud__star {
      transform: rotate(90deg) scale(1.06);
      transition-duration: var(--ylf-duration-slow);
    }
    .member-cloud__spark {
      animation: member-spark var(--ylf-duration-slow) var(--ylf-ease-standard) var(--ylf-duration-press);
    }
  }
}
@media (hover: none) and (prefers-reduced-motion: no-preference) {
  :is(.member-avatar, .member-badge, a, button):active .member-cloud,
  [data-member-pressed] .member-cloud {
    transform: scale(0.9);
    transition-duration: var(--ylf-duration-press);
  }
}
@keyframes member-spark {
  0% {
    transform: translateY(65%) scale(0.25);
  }
  45% {
    opacity: 1;
    transform: scale(1);
  }
  100% {
    opacity: 0;
    transform: translateY(-60%) scale(0.35);
  }
}
</style>
