<script setup lang="ts">
import { ArrowDownIcon } from '@lucide/vue'
import { appIcons } from '~/config/app-icons'

interface FeaturedApp {
  appId: string
  name: string
}

defineProps<{
  apps: readonly FeaturedApp[]
}>()

const emit = defineEmits<{
  explore: []
}>()
</script>

<template>
  <a
    href="#home-apps"
    class="home-hero-apps-strip lg:hidden"
    @click.prevent="emit('explore')"
  >
    <span class="home-hero-apps-strip__icons" aria-hidden="true">
      <img
        v-for="app in apps.slice(0, 5)"
        :key="app.appId"
        :src="appIcons[app.appId]"
        alt=""
        width="24"
        height="24"
        loading="lazy"
        decoding="async"
        fetchpriority="low"
      >
    </span>
    <span class="home-hero-apps-strip__label">精选云端应用 · 向下探索</span>
    <ArrowDownIcon class="home-hero-apps-strip__arrow" aria-hidden="true" />
  </a>
</template>

<style scoped>
.home-hero-apps-strip {
  display: inline-flex;
  max-width: 100%;
  align-items: center;
  gap: 0.55rem;
  min-height: 2.75rem;
  margin-top: 1.25rem;
  padding: 0.35rem 0.85rem 0.35rem 0.45rem;
  border: 1px solid var(--ylf-mat-bubble-border);
  border-radius: 999px;
  background: var(--ylf-mat-bubble-bg);
  box-shadow: var(--ylf-mat-bubble-shadow);
  backdrop-filter: var(--ylf-mat-sky-glass-blur);
  -webkit-backdrop-filter: var(--ylf-mat-sky-glass-blur);
  color: var(--ylf-mat-bubble-text);
  font-size: 0.75rem;
  font-weight: 600;
  transition:
    background-color var(--ylf-duration-fast) var(--ylf-ease-standard),
    transform var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.home-hero-apps-strip:hover {
  background: color-mix(in srgb, var(--ylf-mat-bubble-bg) 94%, var(--ui-primary) 6%);
  transform: translateY(1px);
}

.home-hero-apps-strip__icons {
  display: inline-flex;
  align-items: center;
}

.home-hero-apps-strip__icons img {
  width: 1.5rem;
  height: 1.5rem;
  border: 1.5px solid var(--ylf-mat-bubble-border);
  border-radius: 0.45rem;
  background: var(--ui-bg-elevated);
  object-fit: contain;
}

.home-hero-apps-strip__icons img + img {
  margin-left: -0.35rem;
}

.home-hero-apps-strip__arrow {
  width: 0.9rem;
  height: 0.9rem;
  flex: none;
  opacity: 0.85;
}

@media (min-width: 1024px) {
  .home-hero-apps-strip {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-hero-apps-strip {
    transition: none;
  }

  .home-hero-apps-strip:hover {
    transform: none;
  }
}
</style>
