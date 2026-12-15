<script setup lang="ts">
import MarketFeedback from './MarketFeedback.vue'
import MarketNav from './MarketNav.vue'

defineProps<{ title: string, description: string, busy?: boolean, error?: string, notice?: string }>()
</script>

<template>
  <AppContainer class="py-6 sm:py-10">
    <div class="market mx-auto max-w-4xl space-y-5">
      <SubpageHero :title="title" :description="description" />
      <MarketNav />
      <MarketFeedback :error="error" :notice="notice" />
      <div :aria-busy="busy" class="space-y-5">
        <slot />
      </div>
    </div>
  </AppContainer>
</template>

<style>
.market .ylf-sky-hero__content {
  background: linear-gradient(100deg, rgb(12 35 75 / 48%) 0%, rgb(12 35 75 / 36%) 50%, transparent 80%);
}
.market .ylf-sky-hero__content p {
  color: white;
  text-wrap: balance;
}
.market .panel {
  min-width: 0;
  overflow-wrap: anywhere;
  padding: clamp(1rem, 3vw, 1.65rem);
  border-radius: var(--ylf-radius-lg);
}
.market h2 {
  font-size: 1.125rem;
  font-weight: 650;
}
.market label {
  display: grid;
  min-width: 0;
  gap: 0.4rem;
  font-size: 0.875rem;
  font-weight: 500;
}
.market :is(input, select, textarea) {
  width: 100%;
  min-width: 0;
  border: 1px solid var(--ui-border);
  background: var(--ui-bg);
  border-radius: 0.8rem;
  padding: 0.65rem 0.85rem;
  font-size: 1rem;
  font-weight: 400;
}
.market :is(input, select, textarea):focus {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.market :is(button, input, select):disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.market .actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}
.market :is(button, a)[data-slot='button'] {
  min-height: 2.5rem;
}
.market [data-slot='badge'] {
  flex-shrink: 0;
}
.market :is(input, textarea):read-only {
  background-color: var(--ui-bg-elevated);
}
.market input[type='color'] {
  padding: 0.3rem;
  cursor: pointer;
}
</style>
