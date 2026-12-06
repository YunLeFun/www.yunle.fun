<script setup lang="ts">
import type { ExplorerApp } from '~/types/app-explorer'
import { StarIcon } from '@lucide/vue'
import { computed, shallowRef } from 'vue'
import { isSsoExplorerAppSlug } from '~/config/sso-explorer'
import { getAppDetailPath } from '~/utils/appRoutes'
import AppExplorerIcon from './AppExplorerIcon.vue'

const props = withDefaults(defineProps<{
  app: ExplorerApp
  animateEntrance?: boolean
}>(), {
  animateEntrance: true,
})

const spotlightX = shallowRef(50)
const spotlightY = shallowRef(20)
const appUrl = computed(() => props.app.websiteUrl || props.app.backupUrl)
const ssoConnected = computed(() => isSsoExplorerAppSlug(props.app.slug))

function updateSpotlight(event: PointerEvent) {
  const element = event.currentTarget as HTMLElement
  const bounds = element.getBoundingClientRect()
  spotlightX.value = ((event.clientX - bounds.left) / bounds.width) * 100
  spotlightY.value = ((event.clientY - bounds.top) / bounds.height) * 100
}
</script>

<template>
  <!-- Spotlight interaction adapted from Inspira UI Card Spotlight (MIT): https://github.com/unovue/inspira-ui -->
  <article
    class="app-discovery-card"
    :class="{ 'app-discovery-card--static': !animateEntrance }"
    :style="{
      '--app-accent': app.accent,
      '--spotlight-x': `${spotlightX}%`,
      '--spotlight-y': `${spotlightY}%`,
    }"
    @pointermove="updateSpotlight"
  >
    <div class="app-discovery-card__content">
      <header class="app-discovery-card__header">
        <AppExplorerIcon :app="app" />
        <div class="app-discovery-card__heading">
          <div class="app-discovery-card__eyebrow">
            <span class="app-discovery-card__category">{{ app.categoryLabel }}</span>
            <span v-if="app.featured" class="app-discovery-card__featured" role="img" aria-label="精选应用" title="精选应用">
              <StarIcon aria-hidden="true" />
            </span>
            <span v-if="ssoConnected" class="app-discovery-card__sso">
              <Icon name="i-lucide-shield-check" aria-hidden="true" />
              统一账号
            </span>
          </div>
          <h3 class="app-discovery-card__title">
            <NuxtLink :to="getAppDetailPath(app)">
              {{ app.name }}
            </NuxtLink>
          </h3>
        </div>
      </header>

      <p class="app-discovery-card__description">
        {{ app.description || '一朵等待你亲自探索的应用云。' }}
      </p>

      <ul v-if="app.tags.length" class="app-discovery-card__tags" aria-label="应用标签">
        <li v-for="tag in app.tags.slice(0, 3)" :key="tag">
          {{ tag }}
        </li>
      </ul>

      <footer class="app-discovery-card__actions">
        <NuxtLink :to="getAppDetailPath(app)" class="app-discovery-card__detail-link">
          查看详情
          <Icon name="i-lucide-arrow-right" aria-hidden="true" />
        </NuxtLink>
        <a
          v-if="appUrl"
          :href="appUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="app-discovery-card__external-link"
          @click="trackCloudAchievement({ kind: 'explore', appId: app._id })"
        >
          打开应用
          <Icon name="i-lucide-external-link" aria-hidden="true" />
        </a>
      </footer>
    </div>
  </article>
</template>

<style scoped>
.app-discovery-card {
  position: relative;
  min-height: 19rem;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--ui-border) 78%, transparent);
  border-radius: 1.5rem;
  background: color-mix(in srgb, var(--ui-bg) 88%, transparent);
  box-shadow: 0 18px 55px color-mix(in srgb, var(--app-accent) 7%, transparent);
  transition:
    border-color 180ms ease,
    box-shadow 180ms ease,
    transform var(--ylf-duration-slow) var(--ylf-ease-spring);
  animation: discovery-card-in 760ms var(--ylf-ease-spring) calc(min(var(--i, 0), 12) * 40ms) backwards;
}

.app-discovery-card--static {
  animation: none;
}

@keyframes discovery-card-in {
  from {
    opacity: 0;
    translate: 0 1.25rem;
    scale: 0.95;
  }
}

.app-discovery-card :deep(.app-explorer-icon) {
  transition: transform var(--ylf-duration-slow) var(--ylf-ease-spring);
}

.app-discovery-card__external-link :deep(svg),
.app-discovery-card__detail-link :deep(svg) {
  transition: translate var(--ylf-duration-fast) var(--ylf-ease-standard);
}

.app-discovery-card__detail-link:hover :deep(svg) {
  translate: 3px 0;
}

.app-discovery-card__external-link:hover :deep(svg) {
  translate: 2px -2px;
}

.app-discovery-card::before {
  position: absolute;
  z-index: 0;
  border-radius: inherit;
  background: radial-gradient(
    28rem circle at var(--spotlight-x) var(--spotlight-y),
    color-mix(in srgb, var(--app-accent) 20%, transparent),
    transparent 55%
  );
  content: '';
  inset: 0;
  opacity: 0.75;
  pointer-events: none;
}

.app-discovery-card:focus-within {
  border-color: color-mix(in srgb, var(--app-accent) 42%, var(--ui-border));
}

/* 与 YlfCard 一致：位移与图标动作只给能悬停的精确指针，触屏不会被“按下抬起”误导。 */
@media (hover: hover) and (pointer: fine) {
  .app-discovery-card:hover {
    border-color: color-mix(in srgb, var(--app-accent) 42%, var(--ui-border));
    box-shadow: 0 24px 70px color-mix(in srgb, var(--app-accent) 15%, transparent);
    transform: translateY(-4px);
  }

  .app-discovery-card:hover :deep(.app-explorer-icon) {
    transform: translateY(-3px) rotate(-6deg) scale(1.06);
  }
}

.app-discovery-card__content {
  position: relative;
  z-index: 1;
  display: flex;
  min-height: 19rem;
  flex-direction: column;
  gap: 1rem;
  padding: 1.35rem;
}

.app-discovery-card__header {
  display: flex;
  align-items: center;
  gap: 0.9rem;
}

.app-discovery-card__heading {
  min-width: 0;
}

.app-discovery-card__eyebrow {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  color: var(--ui-text-muted);
  font-size: 0.72rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.app-discovery-card__category {
  white-space: nowrap;
}

.app-discovery-card__featured {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  color: var(--ylf-accent-sun-text);
}

.app-discovery-card__featured svg {
  width: 0.875rem;
  height: 0.875rem;
  fill: currentColor;
}

.app-discovery-card__sso {
  display: inline-flex;
  flex-shrink: 0;
  gap: 0.22rem;
  align-items: center;
  border-radius: 999px;
  padding: 0.12rem 0.45rem;
  background: color-mix(in srgb, var(--ylf-dopa-blue) 12%, transparent);
  color: var(--ylf-dopa-blue);
  letter-spacing: normal;
  white-space: nowrap;
}

.app-discovery-card__sso :deep(svg) {
  width: 0.7rem;
  height: 0.7rem;
}

.app-discovery-card__title {
  overflow: hidden;
  margin-top: 0.2rem;
  font-size: 1.12rem;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-discovery-card__title a:focus-visible,
.app-discovery-card__actions a:focus-visible {
  border-radius: 0.35rem;
  outline: 2px solid var(--app-accent);
  outline-offset: 3px;
}

.app-discovery-card__description {
  display: -webkit-box;
  overflow: hidden;
  color: var(--ui-text-muted);
  font-size: 0.925rem;
  line-height: 1.75;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.app-discovery-card__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.app-discovery-card__tags li {
  border: 1px solid color-mix(in srgb, var(--app-accent) 18%, var(--ui-border));
  border-radius: 999px;
  padding: 0.22rem 0.55rem;
  background: color-mix(in srgb, var(--app-accent) 6%, transparent);
  color: var(--ui-text-muted);
  font-size: 0.72rem;
}

.app-discovery-card__actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-top: auto;
  font-size: 0.82rem;
  font-weight: 600;
}

.app-discovery-card__detail-link,
.app-discovery-card__external-link {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}

.app-discovery-card__detail-link {
  color: var(--app-accent);
}

.app-discovery-card__external-link {
  color: var(--ui-text-muted);
}

@media (prefers-reduced-motion: reduce) {
  .app-discovery-card {
    transition: none;
    animation: none;
  }

  .app-discovery-card:hover :deep(.app-explorer-icon) {
    transform: none;
  }

  .app-discovery-card:hover,
  .app-discovery-card:focus-within {
    transform: none;
  }
}
</style>
