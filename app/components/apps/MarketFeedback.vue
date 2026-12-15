<script setup lang="ts">
defineProps<{ error?: string, notice?: string }>()
</script>

<template>
  <div v-if="error || notice" :role="error ? 'alert' : 'status'" class="flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm leading-6" :class="error ? 'bg-red-500/10 text-red-700 dark:text-red-300' : 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'">
    <Icon :name="error ? 'i-lucide-circle-alert' : 'i-lucide-circle-check'" class="mt-1 size-4 shrink-0" aria-hidden="true" />
    <span class="min-w-0 break-words">{{ error || notice }}</span>
  </div>
</template>
