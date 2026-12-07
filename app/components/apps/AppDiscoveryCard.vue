<script setup lang="ts">
import type { ExplorerApp } from '~/types/app-explorer'
import { StarIcon } from '@lucide/vue'
import { computed } from 'vue'
import { isSsoExplorerAppSlug } from '~/config/sso-explorer'
import { getAppDetailPath } from '~/utils/appRoutes'
import AppExplorerIcon from './AppExplorerIcon.vue'

const props = withDefaults(defineProps<{
  app: ExplorerApp
  animateEntrance?: boolean
}>(), {
  animateEntrance: true,
})

const appUrl = computed(() => props.app.websiteUrl || props.app.backupUrl)
const ssoConnected = computed(() => isSsoExplorerAppSlug(props.app.slug))
</script>

<template>
  <article
    class="app-discovery-card"
    :class="{ 'app-discovery-card--static': !animateEntrance }"
    :style="{ '--app-accent': app.accent }"
  >
    <svg class="app-discovery-card__cloud" viewBox="0 0 120 72" fill="none" aria-hidden="true">
      <path
        class="app-discovery-card__cloud-edge"
        d="M24 62c-10 0-16-6.5-16-15 0-7.5 5.2-13.6 12.6-14.6C24.2 19 37 11 51.5 12c11 0.8 20.4 7 25.3 15.8C80 26.2 83.8 25.5 88 26c9.8 1.2 17 9.5 17 19.2 0 9.8-7.8 16.8-18.2 16.8Z"
      />
      <path
        class="app-discovery-card__cloud-body"
        d="M28 57c-10 0-16-6.5-16-15 0-7.5 5.2-13.6 12.6-14.6C28.2 14 41 6 55.5 7c11 0.8 20.4 7 25.3 15.8C84 21.2 87.8 20.5 92 21c9.8 1.2 17 9.5 17 19.2 0 9.8-7.8 16.8-18.2 16.8Z"
      />
    </svg>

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
  border: 1px solid var(--ui-border-muted);
  border-radius: var(--ylf-radius-lg);
  background: var(--ui-bg-elevated);
  box-shadow: var(--ylf-paper-card-shadow);
  transform-origin: 50% 100%;
  transition:
    border-color var(--ylf-duration-fast) var(--ylf-ease-standard),
    box-shadow var(--ylf-duration-fast) var(--ylf-ease-standard),
    translate var(--ylf-duration-slow) var(--ylf-ease-spring),
    scale var(--ylf-duration-slow) var(--ylf-ease-spring);
  animation: discovery-card-in 760ms var(--ylf-popup-ease) calc(min(var(--i, 0), 12) * 40ms) backwards;
}

.app-discovery-card--static {
  animation: none;
}

@keyframes discovery-card-in {
  0% {
    opacity: 0;
    translate: 0 1.25rem;
    scale: 0.95;
    transform: perspective(900px) rotateX(-18deg);
  }
  40% {
    opacity: 1;
  }
}

.app-discovery-card__cloud {
  position: absolute;
  right: -1rem;
  bottom: -0.9rem;
  z-index: 0;
  width: 7.5rem;
  height: 4.5rem;
  opacity: 0.72;
  pointer-events: none;
  transform-origin: 50% 100%;
  transition: transform 900ms var(--ylf-ease-spring);
}

.dark .app-discovery-card__cloud {
  opacity: 0.4;
}

.app-discovery-card__cloud-edge {
  fill: color-mix(in srgb, var(--app-accent) 14%, transparent);
}

.app-discovery-card__cloud-body {
  fill: color-mix(in srgb, var(--app-accent) 8%, var(--ui-bg-muted));
}

.app-discovery-card :deep(.app-explorer-icon) {
  transform-origin: 50% 90%;
  transition:
    transform var(--ylf-duration-slow) var(--ylf-popup-ease),
    filter var(--ylf-duration-slow) var(--ylf-ease-standard);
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

.app-discovery-card:focus-within {
  border-color: color-mix(in srgb, var(--app-accent) 42%, var(--ui-border));
}

.app-discovery-card:active {
  scale: 0.985;
}

/* 与 HomeAppCard 保持同一卡纸悬停质感，触屏不触发位移动作。 */
@media (hover: hover) and (pointer: fine) {
  .app-discovery-card:hover {
    border-color: color-mix(in srgb, var(--app-accent) 42%, var(--ui-border));
    box-shadow: var(--ylf-paper-card-shadow-hover);
    translate: 0 -3px;
  }

  .app-discovery-card:hover :deep(.app-explorer-icon) {
    transform: translateY(-5px) rotateX(-10deg) scale(1.08);
    filter: drop-shadow(-2px 5px 2px color-mix(in srgb, var(--app-accent) 28%, rgb(15 23 42 / 14%)));
  }

  .app-discovery-card:hover .app-discovery-card__cloud {
    transform: translateX(-0.75rem) translateY(-3px) rotateX(-12deg) scale(1.04);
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
  gap: 0.45rem;
  color: var(--ui-text-muted);
  font-size: 0.72rem;
}

.app-discovery-card__category {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--ui-border-muted);
  border-radius: var(--ylf-radius-sm);
  padding: 0.1rem 0.45rem;
  background: var(--ui-bg-muted);
  color: var(--ui-text-muted);
  font-weight: 550;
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
  white-space: nowrap;
}

.app-discovery-card__sso :deep(svg) {
  width: 0.7rem;
  height: 0.7rem;
}

.app-discovery-card__title {
  overflow: hidden;
  margin-top: 0.25rem;
  font-family: var(--ylf-font-heading);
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
  border-radius: var(--ylf-radius-sm);
  padding: 0.2rem 0.52rem;
  background: color-mix(in srgb, var(--app-accent) 6%, var(--ui-bg-elevated));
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

@media (max-width: 639px) {
  .app-discovery-card,
  .app-discovery-card__content {
    min-height: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .app-discovery-card,
  .app-discovery-card__cloud {
    transition: none;
    animation: none;
  }

  .app-discovery-card:hover :deep(.app-explorer-icon),
  .app-discovery-card:hover .app-discovery-card__cloud {
    transform: none;
    filter: none;
  }

  .app-discovery-card:hover,
  .app-discovery-card:active,
  .app-discovery-card:focus-within {
    transform: none;
    translate: none;
    scale: none;
  }
}
</style>
