<script setup lang="ts">
defineOptions({ inheritAttrs: false })
defineProps<{ error?: string, notice?: string }>()
</script>

<template>
  <AppStatusRegion politeness="assertive">
    <div
      v-if="error"
      v-bind="$attrs"
      class="flex items-start gap-2.5 rounded-xl bg-red-500/10 px-4 py-3 text-sm leading-6 text-red-700 dark:text-red-300"
    >
      <Icon name="i-lucide-circle-alert" class="mt-1 size-4 shrink-0" aria-hidden="true" />
      <span class="min-w-0 break-words">{{ error }}</span>
    </div>
  </AppStatusRegion>
  <AppStatusRegion politeness="polite">
    <div
      v-if="!error && notice"
      v-bind="$attrs"
      class="flex items-start gap-2.5 rounded-xl bg-emerald-500/10 px-4 py-3 text-sm leading-6 text-emerald-800 dark:text-emerald-300"
    >
      <Icon name="i-lucide-circle-check" class="mt-1 size-4 shrink-0" aria-hidden="true" />
      <span class="min-w-0 break-words">{{ notice }}</span>
    </div>
  </AppStatusRegion>
</template>
