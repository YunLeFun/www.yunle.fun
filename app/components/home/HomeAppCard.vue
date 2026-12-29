<script setup lang="ts">
import type { SsoExplorerApp } from '~/types/app-explorer'
import AppProductIcon from '~/components/apps/AppProductIcon.vue'
import { getOfficialEntryPath } from '~/utils/appRoutes'

withDefaults(defineProps<{
  app: SsoExplorerApp
  highlighted?: boolean
}>(), {
  highlighted: false,
})
</script>

<template>
  <article
    class="home-app-card"
    :class="{ 'is-highlighted': highlighted }"
    :style="{ '--app-accent': app.accent }"
    :data-testid="`sso-app-${app.appId}`"
  >
    <a :href="app.origin" target="_blank" rel="noopener noreferrer" class="home-app-card__link">
      <span class="home-app-card__art" aria-hidden="true">
        <svg class="home-app-card__cloud" viewBox="0 0 120 72" fill="none">
          <path
            class="home-app-card__cloud-edge"
            d="M24 62c-10 0-16-6.5-16-15 0-7.5 5.2-13.6 12.6-14.6C24.2 19 37 11 51.5 12c11 0.8 20.4 7 25.3 15.8C80 26.2 83.8 25.5 88 26c9.8 1.2 17 9.5 17 19.2 0 9.8-7.8 16.8-18.2 16.8Z"
          />
          <path
            class="home-app-card__cloud-body"
            d="M28 57c-10 0-16-6.5-16-15 0-7.5 5.2-13.6 12.6-14.6C28.2 14 41 6 55.5 7c11 0.8 20.4 7 25.3 15.8C84 21.2 87.8 20.5 92 21c9.8 1.2 17 9.5 17 19.2 0 9.8-7.8 16.8-18.2 16.8Z"
          />
        </svg>
        <AppProductIcon :app="app" class="home-app-card__logo" />
        <span class="home-app-card__arrow">
          <Icon name="i-lucide-arrow-up-right" />
        </span>
      </span>
      <span class="home-app-card__copy">
        <strong>{{ app.name }}</strong>
        <span class="home-app-card__description">{{ app.description }}</span>
        <span class="home-app-card__status">
          <Icon name="i-lucide-badge-check" aria-hidden="true" />
          统一账号
        </span>
      </span>
      <span class="sr-only">，在新标签页打开</span>
    </a>
    <NuxtLink
      v-if="app.detailSlug"
      :to="getOfficialEntryPath(app.detailSlug)"
      class="home-app-card__detail"
      :aria-label="`查看 ${app.name} 的站内详情`"
    >
      详情
      <Icon name="i-lucide-arrow-right" aria-hidden="true" />
    </NuxtLink>
  </article>
</template>

<style scoped>
.home-app-card {
  position: relative;
  min-width: 0;
  border: 1px solid var(--ui-border-muted);
  border-radius: var(--ylf-radius-lg);
  background-color: var(--ui-bg-elevated);
  background-image: var(--ylf-liquid-card-sheen);
  box-shadow: var(--ylf-paper-card-shadow);
  transform-origin: 50% 100%;
  transition:
    border-color var(--ylf-duration-fast) var(--ylf-ease-standard),
    box-shadow var(--ylf-duration-fast) var(--ylf-ease-standard),
    translate var(--ylf-duration-slow) var(--ylf-ease-spring),
    scale var(--ylf-duration-slow) var(--ylf-ease-spring);
  animation: home-card-in var(--ylf-popup-duration) var(--ylf-popup-ease) calc(var(--i, 0) * 45ms) backwards;
}

@keyframes home-card-in {
  0% {
    opacity: 0;
    translate: 0 1.25rem;
    scale: 0.95;
    transform: perspective(900px) rotateX(-20deg);
  }
  40% {
    opacity: 1;
  }
}

.home-app-card__link {
  display: flex;
  height: 100%;
  flex-direction: column;
  gap: 0.85rem;
  border-radius: inherit;
  padding: 0.55rem;
  scroll-margin-top: 5rem;
}

.home-app-card__art {
  position: relative;
  display: grid;
  height: 6.25rem;
  flex: none;
  place-items: center;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--app-accent) 14%, transparent);
  border-radius: var(--ylf-radius-art);
  background-color: color-mix(in srgb, var(--app-accent) 8%, var(--ui-bg-muted));
  background-image: var(--ylf-paper-grain);
  background-size: 64px 64px;
  perspective: 560px;
}

.home-app-card__art::after {
  position: absolute;
  inset: auto 0 0;
  height: 5px;
  background: linear-gradient(
    to bottom,
    transparent,
    color-mix(in srgb, var(--ylf-paper-crease) 75%, transparent) 85%,
    color-mix(in srgb, var(--ylf-paper-rim) 40%, transparent)
  );
  pointer-events: none;
  content: '';
}

.home-app-card__cloud {
  position: absolute;
  right: -1rem;
  bottom: -0.9rem;
  width: 7.5rem;
  height: 4.5rem;
  pointer-events: none;
  transform-origin: 50% 100%;
  transition: transform 900ms var(--ylf-ease-spring);
}

.home-app-card__cloud-edge {
  fill: color-mix(in srgb, var(--app-accent) 20%, transparent);
}

.home-app-card__cloud-body {
  fill: color-mix(in srgb, var(--app-accent) 12%, var(--ui-bg-elevated));
}

.home-app-card__logo {
  z-index: 1;
  font-size: 1.2rem;
  transform-origin: 50% 90%;
  transition:
    transform var(--ylf-duration-slow) var(--ylf-ease-spring),
    filter var(--ylf-duration-slow) var(--ylf-ease-standard);
}

.home-app-card__arrow {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  display: grid;
  width: 1.75rem;
  height: 1.75rem;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--ui-border-muted) 65%, transparent);
  border-radius: 50%;
  background: var(--ui-bg-elevated);
  color: var(--ui-text-muted);
  transition:
    color var(--ylf-duration-fast) var(--ylf-ease-standard),
    border-color var(--ylf-duration-fast) var(--ylf-ease-standard),
    transform var(--ylf-duration-fast) var(--ylf-ease-spring);
}

.home-app-card__arrow :deep(svg) {
  width: 0.85rem;
  height: 0.85rem;
}

.home-app-card__copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  padding: 0 0.55rem 0.5rem;
}

.home-app-card__copy strong {
  color: var(--ui-text-highlighted);
  font-size: 0.95rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.home-app-card__description {
  margin-top: 0.3rem;
  color: var(--ui-text-muted);
  font-size: 0.75rem;
  line-height: 1.65;
}

.home-app-card__status {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  margin-top: auto;
  padding-top: 0.85rem;
  color: var(--ui-text-muted);
  font-size: 0.65rem;
}

.home-app-card__status :deep(svg) {
  width: 0.85rem;
  height: 0.85rem;
  color: var(--ui-primary);
}

.home-app-card__detail {
  position: absolute;
  right: 1.1rem;
  bottom: 0.35rem;
  display: inline-flex;
  min-height: 2.75rem;
  min-width: 3rem;
  align-items: center;
  gap: 0.2rem;
  border-radius: 0.3rem;
  color: var(--ui-primary);
  font-size: 0.7rem;
}

.home-app-card__detail :deep(svg) {
  width: 0.75rem;
  height: 0.75rem;
}

.home-app-card:focus-within {
  border-color: color-mix(in srgb, var(--app-accent) 42%, var(--ui-border));
}

@media (hover: hover) and (pointer: fine) {
  .home-app-card:hover {
    border-color: color-mix(in srgb, var(--app-accent) 42%, var(--ui-border));
    box-shadow: var(--ylf-paper-card-shadow-hover);
    translate: 0 -3px;
  }

  .home-app-card__link:hover .home-app-card__logo {
    transform: translateY(-5px) rotateX(-10deg) scale(1.07);
    filter: drop-shadow(-2px 5px 2px color-mix(in srgb, var(--app-accent) 32%, rgb(15 23 42 / 14%)));
  }

  .home-app-card__link:hover .home-app-card__cloud {
    transform: translateX(-0.7rem) translateY(-4px) rotateX(-12deg) scale(1.05);
  }

  .home-app-card__link:hover .home-app-card__arrow {
    border-color: color-mix(in srgb, var(--app-accent) 40%, var(--ui-border));
    color: var(--app-accent);
    transform: translate(1px, -2px) scale(1.06);
  }
}

.home-app-card.is-highlighted,
.home-app-card.is-highlighted:focus-within {
  border-color: color-mix(in srgb, var(--app-accent) 70%, var(--ui-primary));
  box-shadow:
    0 0 0 3px color-mix(in srgb, var(--app-accent) 28%, transparent),
    var(--ylf-paper-card-shadow-hover);
  translate: 0 -4px;
}

/* 按下时像轻按一张卡纸，贴回纸面，松开后弹回。 */
.home-app-card:active {
  translate: -1px 2px;
  box-shadow: var(--ylf-paper-card-shadow-active);
  transition-duration: 90ms;
  transition-timing-function: ease-out;
}

.home-app-card.is-highlighted:active {
  box-shadow:
    0 0 0 3px color-mix(in srgb, var(--app-accent) 28%, transparent),
    var(--ylf-paper-card-shadow-active);
}

.home-app-card__link:focus-visible,
.home-app-card__detail:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 3px;
}

@media (prefers-reduced-motion: reduce) {
  .home-app-card,
  .home-app-card__logo,
  .home-app-card__cloud,
  .home-app-card__arrow {
    transition: none;
  }

  .home-app-card,
  .home-app-card:active,
  .home-app-card:hover,
  .home-app-card.is-highlighted {
    transform: none;
    translate: none;
    animation: none;
    scale: none;
  }

  .home-app-card__link:hover .home-app-card__logo,
  .home-app-card__link:hover .home-app-card__cloud,
  .home-app-card__link:hover .home-app-card__arrow {
    transform: none;
    filter: none;
  }
}
</style>
