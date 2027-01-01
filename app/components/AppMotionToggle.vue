<script setup lang="ts">
import { PauseIcon, PlayIcon } from '@lucide/vue'
import { useMounted } from '@vueuse/core'
import { useMotionPreference } from '~/composables/useMotionPreference'

const { isPaused, osReduced, toggleMotion } = useMotionPreference()
const mounted = useMounted()

// 浏览器保存的偏好与系统动效设置只在客户端挂载后可见，避免 SSR 与首帧 hydration 不一致。
const activePaused = computed(() => mounted.value && isPaused.value)
const label = computed(() => {
  if (!activePaused.value)
    return '暂停动画'
  return osReduced.value ? '已随系统设置暂停动画' : '已暂停动画，点击恢复动画'
})
const title = computed(() => {
  if (!activePaused.value)
    return '暂停动画'
  return osReduced.value ? '系统已开启减少动态效果' : '恢复动画'
})
</script>

<template>
  <button
    type="button"
    data-slot="button"
    data-testid="motion-toggle"
    class="app-motion-toggle inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 border border-transparent text-sm font-medium whitespace-nowrap text-[var(--ylf-c-text-2)] transition-colors duration-150 outline-none select-none hover:bg-[var(--ylf-c-bg-soft)] hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--ylf-c-brand)]"
    :class="activePaused ? 'rounded-full lg:px-3.5' : 'rounded-[10px]'"
    :aria-pressed="activePaused"
    :aria-label="label"
    :title="title"
    @click="toggleMotion"
  >
    <PlayIcon v-if="activePaused" class="size-4 shrink-0 fill-current" aria-hidden="true" />
    <PauseIcon v-else class="size-5 shrink-0" aria-hidden="true" />
    <span v-if="activePaused" class="hidden text-[0.8125rem] leading-none lg:inline">已暂停动画</span>
  </button>
</template>

<style scoped>
.app-motion-toggle[aria-pressed='true'] {
  border-color: color-mix(in srgb, var(--ylf-c-brand) 28%, var(--ui-border));
  background: var(--ylf-c-brand-soft);
  color: var(--ylf-c-brand-hover);
}

.app-motion-toggle[aria-pressed='true']:hover {
  background: color-mix(in srgb, var(--ylf-c-brand-soft) 80%, var(--ylf-c-brand) 12%);
}
</style>
