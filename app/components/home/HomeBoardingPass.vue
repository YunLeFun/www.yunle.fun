<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

defineProps<{ to: RouteLocationRaw, label: string, compact?: boolean }>()
</script>

<template>
  <NuxtLink :to="to" data-cloud-link class="home-ticket" :class="{ 'home-ticket--compact': compact }">
    {{ label }}
    <span class="home-ticket__stub" aria-hidden="true">
      <PaperPlane ink />
    </span>
  </NuxtLink>
</template>

<style scoped>
.home-ticket {
  --stub: 3rem;
  position: relative;
  isolation: isolate;
  display: inline-flex;
  min-height: 3.125rem;
  align-items: center;
  gap: 1.25em;
  padding-inline-start: 1.5em;
  border-radius: 0.625rem;
  color: #153453;
  font-size: 1rem;
  font-weight: 600;
  letter-spacing: 0.025em;
  text-shadow: none;
  white-space: nowrap;
}

/* 只裁底纸，保留完整的点击区域和焦点环。 */
.home-ticket::before {
  content: '';
  position: absolute;
  z-index: -1;
  inset: 0;
  border-radius: inherit;
  background: #ffde75;
  mask:
    radial-gradient(circle 4.5px at calc(100% - var(--stub)) top, transparent 92%, #000 108%) top / 100% 51% no-repeat,
    radial-gradient(circle 4.5px at calc(100% - var(--stub)) bottom, transparent 92%, #000 108%) bottom / 100% 51%
      no-repeat;
}

.home-ticket:is(:hover, :focus-visible)::before {
  background: #ffe795;
}

.home-ticket:active::before {
  background: #fbd05a;
}

.home-ticket:focus-visible {
  outline: 2px solid white;
  outline-offset: 4px;
}

.home-ticket__stub {
  display: grid;
  width: var(--stub);
  height: 2em;
  place-items: center;
  border-inline-start: 1px dashed rgb(21 52 83 / 40%);
}

.home-ticket__stub svg {
  width: 1.32em;
  rotate: -6deg;
}

@media (prefers-reduced-motion: no-preference) {
  .home-ticket::before {
    transition: background-color 150ms ease;
  }

  .home-ticket__stub svg {
    transition: transform 340ms var(--ylf-ease-spring);
  }

  .home-ticket:is(:hover, :focus-visible, :active) .home-ticket__stub svg {
    transform: translate(12%, -16%) rotate(-8deg);
  }
}

@media (max-width: 767px) {
  .home-ticket {
    min-height: 3rem;
    font-size: 0.9375rem;
  }
}

.home-ticket--compact {
  --stub: 2.375rem;
  min-height: 2.75rem;
  padding-inline-start: 1em;
  gap: 0.875em;
  font-size: 0.875rem;
}

.home-ticket--compact:focus-visible {
  outline-color: var(--home-ink);
}
</style>
