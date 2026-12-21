<script setup lang="ts">
defineProps<{ asset: 'coin' | 'points', compact?: boolean }>()
</script>

<template>
  <span class="asset-icon grid shrink-0 place-items-center" :class="compact ? 'size-8 rounded-[9px]' : 'size-10 rounded-xl'" :data-kind="asset" aria-hidden="true">
    <Icon :name="asset === 'coin' ? 'i-lucide-coins' : 'i-lucide-sparkles'" :class="compact ? 'size-4' : 'size-5'" />
  </span>
</template>

<style scoped>
.asset-icon {
  background: var(--ylf-accent-cyan-soft);
  color: var(--ylf-accent-cyan-text);
}
.asset-icon[data-kind='coin'] {
  background: var(--ylf-accent-sun-soft);
  color: var(--ylf-accent-sun-text);
  --turn: 180deg;
}
@media (prefers-reduced-motion: no-preference) {
  .asset-icon {
    animation: asset-arrive 540ms var(--ylf-ease-spring);
    transition: transform 300ms var(--ylf-ease-spring);
  }
  :is(a:hover, a:focus-visible) .asset-icon {
    transform: translateY(-2px) rotate(-8deg);
  }
}
@keyframes asset-arrive {
  from {
    transform: scale(0.75) rotateY(var(--turn, 0deg)) rotate(-18deg);
  }
}
</style>
