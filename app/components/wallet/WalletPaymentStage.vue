<script setup lang="ts">
import type { PaymentPhase } from '~/types/payment'

defineProps<{ phase: PaymentPhase }>()
</script>

<template>
  <div class="max-h-[calc(100dvh-2rem)] min-w-0 overflow-y-auto" aria-live="polite">
    <div :key="phase" class="payment-stage min-w-0 space-y-5 p-5 sm:p-6" :data-phase="phase">
      <slot />
    </div>
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .payment-stage {
    animation: stage-enter 240ms ease-out;
  }
  [data-phase='success'] :deep(.payment-icon) {
    animation: settled 640ms var(--ylf-ease-spring);
  }
}
@keyframes stage-enter {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}
@keyframes settled {
  from {
    transform: scale(0.6) rotate(-20deg);
  }
  45% {
    box-shadow: 0 0 0 0 currentColor;
  }
  to {
    box-shadow: 0 0 0 15px transparent;
  }
}
</style>
