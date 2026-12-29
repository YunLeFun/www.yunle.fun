<script setup lang="ts">
defineProps<{ ink?: boolean }>()
</script>

<template>
  <svg viewBox="0 0 112 74" fill="none" aria-hidden="true" focusable="false" :class="{ 'plane-ink': ink }">
    <path fill="var(--plane-paper, white)" d="M1 25 111 1 30 37Z" />
    <path fill="var(--plane-fold, #a3c9eb)" d="M30 37 111 1 37 66Z" />
    <path fill="var(--plane-shadow, #5186bb)" d="m37 66 9-21 15 6Z" />
    <path fill="var(--plane-wing, #f4f9ff)" d="M45 45 111 1 78 73Z" />
    <path fill="var(--plane-stripe, #ffd263)" d="M52 51 111 1 57 55ZM65 62 111 1 70 66Z" />
    <path fill="white" opacity=".35" d="m30 37 81-36L33 40l4 26Z" />
  </svg>
</template>

<style scoped>
.plane-ink {
  --plane-paper: currentColor;
  --plane-wing: currentColor;
  --plane-fold: color-mix(in srgb, currentColor 55%, transparent);
  --plane-shadow: currentColor;
  --plane-stripe: transparent;
}
</style>
