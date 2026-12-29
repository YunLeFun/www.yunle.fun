<script setup lang="ts">
import type { SsoExplorerApp } from '~/types/app-explorer'
import { getOfficialEntryPath } from '~/utils/appRoutes'
import HomeDestinationArt from './HomeDestinationArt.vue'

defineProps<{
  app: SsoExplorerApp
  index: number
  highlighted: boolean
}>()
</script>

<template>
  <article
    class="home-app-card"
    :class="{ 'is-highlighted': highlighted }"
    :data-testid="`sso-app-${app.appId}`"
  >
    <a :href="app.origin" target="_blank" rel="noopener noreferrer" class="home-app-card__link">
      <HomeDestinationArt :app="app" :index="index" />
      <span class="home-app-card__arrow" aria-hidden="true">
        <Icon name="i-lucide-arrow-up-right" />
      </span>
      <span class="home-app-card__copy">
        <strong>{{ app.name }}</strong>
        <span>{{ app.description }}</span>
      </span>
      <span class="sr-only">，在新标签页打开</span>
      <span v-if="!app.detailSlug" class="home-app-card__action">
        打开应用
        <Icon name="i-lucide-arrow-up-right" aria-hidden="true" />
      </span>
    </a>
    <NuxtLink
      v-if="app.detailSlug"
      :to="getOfficialEntryPath(app.detailSlug)"
      class="home-app-card__action"
      :aria-label="`查看 ${app.name} 的站内详情`"
    >
      详情
      <Icon name="i-lucide-arrow-right" aria-hidden="true" />
    </NuxtLink>
  </article>
</template>

<style scoped>
.home-app-card {
  --inset: clamp(1rem, 1.6vw, 1.375rem);
  --destination-paper: color-mix(in srgb, var(--ylf-dopa-blue) 4%, var(--ui-bg));
  position: relative;
  border-radius: 1.5rem;
  background: var(--destination-paper);
  box-shadow: 0 6px 12px -8px rgb(28 79 134 / 20%);
  color: var(--home-ink);
  scroll-snap-align: start;
  scroll-margin-block: 5rem 1.5rem;
}

.home-app-card__link {
  display: block;
  height: 100%;
  padding-bottom: 3.75rem;
  border-radius: inherit;
  overflow: hidden;
}

.home-app-card__arrow {
  position: absolute;
  top: 0.875rem;
  right: 0.875rem;
  display: grid;
  width: 2.125rem;
  height: 2.125rem;
  place-items: center;
  border-radius: 50%;
  color: #164777;
  background: rgb(255 255 255 / 90%);
  box-shadow: 0 3px 6px rgb(21 60 120 / 16%);
  font-size: 1.125rem;
}

.home-app-card__copy {
  display: grid;
  gap: 0.375rem;
  padding: 0.25rem var(--inset) 0;
  color: var(--ui-text-muted);
  font-size: 0.9375rem;
  line-height: 1.6;
  text-wrap: pretty;
}

.home-app-card__copy strong {
  color: var(--home-ink);
  font-size: clamp(1.125rem, 1.65vw, 1.375rem);
  line-height: 1.35;
}

.home-app-card__action {
  display: inline-flex;
  position: absolute;
  bottom: 0.5rem;
  left: calc(var(--inset) - 0.5rem);
  min-height: 2.75rem;
  align-items: center;
  gap: 0.375rem;
  padding-inline: 0.5rem;
  border-radius: 0.75rem;
  font-size: 0.875rem;
  font-weight: 600;
}

.home-app-card__action:hover,
.home-app-card__link:hover .home-app-card__action {
  text-decoration: underline;
  text-underline-offset: 0.25em;
}

.home-app-card__link:focus-visible,
.home-app-card.is-highlighted .home-app-card__link {
  outline: 3px solid var(--ylf-c-brand);
  outline-offset: -4px;
}

.home-app-card.is-highlighted .home-app-card__arrow {
  background: #ffde75;
}

@media (prefers-reduced-motion: no-preference) {
  .home-app-card {
    transition: transform 260ms var(--ylf-ease-spring);
  }

  .home-app-card:is(:hover, :focus-within) {
    transform: translateY(-4px);
  }
}
</style>
