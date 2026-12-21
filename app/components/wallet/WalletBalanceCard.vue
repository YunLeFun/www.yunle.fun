<script setup lang="ts">
import { liquidCard } from '~/components/ui/surface'

defineProps<{
  asset: 'coin' | 'points'
  label: string
  value: number
  format?: (value: number) => string
  unavailable?: boolean
}>()
</script>

<template>
  <section :class="liquidCard" class="asset-card ylf-rise flex flex-col" :data-asset="asset" :aria-label="label">
    <div class="flex flex-wrap items-center gap-2">
      <span class="asset-icon grid size-10 place-items-center rounded-xl">
        <Icon :name="asset === 'coin' ? 'i-lucide-coins' : 'i-lucide-sparkles'" class="size-5" />
      </span>
      <h2 class="text-sm font-medium">
        {{ label }}
      </h2>
      <slot name="action" />
    </div>
    <p class="my-5 flex flex-wrap items-baseline gap-x-2">
      <span v-if="unavailable" class="balance-number">—</span>
      <AppCountUp v-else :value="value" :format="format" class="balance-number min-w-0 font-semibold tracking-tight" />
      <span class="text-sm text-muted">{{ asset === 'coin' ? '云币' : '点' }}</span>
    </p>
    <slot />
  </section>
</template>

<style scoped>
.asset-card {
  --asset-tint: var(--ylf-accent-cyan-soft);
  --asset-ink: var(--ylf-accent-cyan-text);
  position: relative;
  isolation: isolate;
}
.asset-card[data-asset='coin'] {
  --asset-tint: var(--ylf-accent-sun-soft);
  --asset-ink: var(--ylf-accent-sun-text);
}
.asset-card::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  background: radial-gradient(ellipse 80% 14rem at 0 0, var(--asset-tint), transparent);
  pointer-events: none;
}
.asset-icon {
  background: var(--asset-tint);
  color: var(--asset-ink);
}
.balance-number {
  color: var(--ylf-c-brand);
  font-size: clamp(2rem, 9vw, var(--ylf-text-display));
  line-height: 1.1;
  overflow-wrap: anywhere;
}
@media (prefers-reduced-motion: no-preference) {
  .asset-icon {
    animation: asset-arrive 540ms var(--ylf-ease-spring);
  }
  .asset-card[data-asset='coin'] .asset-icon {
    --turn: 180deg;
  }
}
@keyframes asset-arrive {
  from {
    transform: scale(0.75) rotateY(var(--turn, 0deg)) rotate(-18deg);
  }
}
</style>
