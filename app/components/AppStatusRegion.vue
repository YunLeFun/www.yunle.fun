<script setup lang="ts">
const props = withDefaults(defineProps<{
  politeness?: 'polite' | 'assertive'
  atomic?: boolean
  message?: string
}>(), {
  politeness: 'polite',
  atomic: false,
  message: '',
})

// Lock role and aria-live on mount so assistive technologies never lose announcements due to dynamic role mutation.
const liveMode = props.politeness === 'assertive' ? 'assertive' : 'polite'
const regionRole = liveMode === 'assertive' ? 'alert' : 'status'
</script>

<template>
  <div
    class="app-status-region"
    :role="regionRole"
    :aria-live="liveMode"
    :aria-atomic="atomic ? 'true' : undefined"
  >
    <slot>{{ message }}</slot>
  </div>
</template>

<style scoped>
.app-status-region:empty {
  margin: 0 !important;
  padding: 0 !important;
  border: 0 !important;
}
</style>
