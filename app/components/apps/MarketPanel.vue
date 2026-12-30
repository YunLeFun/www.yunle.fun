<script setup lang="ts">
import MarketFeedback from './MarketFeedback.vue'
import MarketNav from './MarketNav.vue'

withDefaults(defineProps<{
  title: string
  description?: string
  section?: 'apps' | 'profile'
  back?: string
  backLabel?: string
  sticky?: boolean
  busy?: boolean
  error?: string
  notice?: string
}>(), {
  back: '/profile',
  backLabel: '返回个人中心',
  section: 'apps',
})
</script>

<template>
  <AppContainer class="pb-8">
    <div class="market">
      <MarketNav :section="section" tabs />
      <div :class="{ 'market-toolbar': sticky }">
        <div class="flex items-center gap-1.5 py-3 sm:gap-2.5 sm:py-5">
          <NuxtLink
            :to="back" :aria-label="backLabel"
            class="-ml-3 grid size-11 shrink-0 place-items-center rounded-xl text-highlighted hover:bg-elevated"
          >
            <Icon name="i-lucide-arrow-left" class="size-5" aria-hidden="true" />
          </NuxtLink>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 sm:gap-2.5">
              <h1 class="text-xl font-semibold tracking-tight text-highlighted [overflow-wrap:anywhere] sm:text-2xl">
                {{ title }}
              </h1>
              <slot name="count" />
            </div>
            <p v-if="description" class="mt-1 text-sm text-muted [overflow-wrap:anywhere]">
              {{ description }}
            </p>
          </div>
          <slot name="actions" />
        </div>
        <MarketFeedback :error="error" :notice="notice" class="mb-3" />
      </div>
      <div :aria-busy="busy" class="space-y-6 sm:pt-1">
        <slot />
      </div>
    </div>
  </AppContainer>
</template>

<style>
.market {
  --ui-border: color-mix(in srgb, var(--ui-text-highlighted) 10%, transparent);
  --market-field: color-mix(in srgb, var(--ui-bg-accented) 62%, var(--ui-bg));
  --market-field-hover: color-mix(in srgb, var(--market-field) 95%, var(--ui-text-highlighted));
  --market-control-height: 2.5rem;
  --market-scroll-margin: 5rem;
  --market-radius: 0.625rem;
  overflow-wrap: anywhere;
}

:is(.dark, .ylf-theme-dark) .market {
  --market-field: color-mix(in srgb, var(--ui-bg-accented) 80%, var(--ylf-c-brand-soft));
}

@media (min-height: 32rem) {
  .market:has(.market-toolbar) {
    --market-scroll-margin: 10rem;
  }

  .market-toolbar {
    position: sticky;
    top: 4rem;
    z-index: 20;
    display: flow-root;
    background: var(--ui-bg);
  }
}

.market h2 {
  color: var(--ui-text-highlighted);
  font-size: clamp(1.125rem, 1.5vw, 1.3125rem);
  line-height: 1.4;
  font-weight: 600;
}

.market [data-slot='field'] {
  min-width: 0;
  gap: 0.375rem;
}

.market [data-slot='field-label'] {
  gap: 0.25rem;
  color: color-mix(in srgb, var(--ui-text-highlighted) 78%, var(--ui-text-muted));
}

.market
  :is(
    [data-slot='input'],
    [data-slot='input-group'],
    [data-slot='select-trigger'],
    [data-slot='textarea'],
    .market-control
  ) {
  min-width: 0;
  border-color: transparent;
  border-radius: var(--market-radius);
  background-color: var(--market-field);
  box-shadow: none;

  &:hover:not(:disabled) {
    background-color: var(--market-field-hover);
  }

  &:focus-within:not(button),
  &:focus-visible {
    border-color: color-mix(in srgb, var(--ui-primary) 55%, transparent);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--ui-primary) 13%, transparent);
  }

  &:is([aria-invalid='true'], :has([aria-invalid='true']), :user-invalid) {
    border-color: var(--ui-error);
  }
}

.market [data-slot='select-trigger'][data-state='open'] {
  color: var(--ui-primary);
  background-color: var(--market-field-hover);
}

.market :is([data-slot='input'], [data-slot='input-group'], [data-slot='select-trigger']) {
  height: var(--market-control-height);
}

.market :is([data-slot='input'], [data-slot='select-trigger'], [data-slot='textarea']) {
  padding-inline: 0.75rem;
}

.market [data-slot='textarea'] {
  min-height: 5rem;
  field-sizing: fixed;
  resize: vertical;
  padding-block: 0.5rem;
}

.market [data-slot='input-group-control'] {
  height: 100%;
}

.market [data-slot='input-group']:has(input:read-only) {
  color: var(--ui-text-muted);
}

.market :is(input, textarea, button, summary, a) {
  scroll-margin-block: var(--market-scroll-margin) 1rem;
}

.market .actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.market [data-slot='badge'] {
  flex-shrink: 0;
}

.market [data-slot='button'] {
  border-radius: var(--market-radius);
}

.market [data-ylf-appearance='solid'][data-ylf-tone='blue'] {
  --_ylf-fill: var(--ylf-palette-blue);
  --_ylf-hover: color-mix(in srgb, var(--ylf-palette-blue) 90%, black);
  --_ylf-on: white;
}

.market [data-slot='button']:is([data-variant='outline'], [data-variant='secondary']):not([data-ylf-appearance]) {
  border-color: transparent;
  background: var(--market-field);

  &:hover:not(:disabled) {
    background: var(--market-field-hover);
  }
}

@media (forced-colors: active) {
  .market :is(input, textarea, button, .market-control) {
    outline: 1px solid ButtonText;
  }
}

@media (max-width: 767px), (pointer: coarse) {
  .market {
    --market-control-height: 2.75rem;
  }

  .market :is(button, a)[data-slot='button'] {
    min-height: 2.75rem;
  }

  .market :is(input, textarea) {
    font-size: 1rem;
  }
}
</style>
