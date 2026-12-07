<script setup lang="ts">
import type { ExplorerApp } from '~/types/app-explorer'
import { computed, shallowRef, watch } from 'vue'
import { appIcons, resolveAppIconSrc } from '~/config/app-icons'

const props = defineProps<{
  app: ExplorerApp
}>()

const usesBundledFallback = shallowRef(false)
const imageFailed = shallowRef(false)
const primaryImageSource = computed(() => resolveAppIconSrc(props.app, { preferLogo: true }))
const fallbackBundledIcon = computed(() => appIcons[props.app.slug])
const imageSource = computed(() => usesBundledFallback.value ? fallbackBundledIcon.value : primaryImageSource.value)

watch(primaryImageSource, () => {
  usesBundledFallback.value = false
  imageFailed.value = false
})

function handleImageError() {
  if (!usesBundledFallback.value && fallbackBundledIcon.value && primaryImageSource.value !== fallbackBundledIcon.value)
    usesBundledFallback.value = true
  else
    imageFailed.value = true
}
</script>

<template>
  <span
    class="app-explorer-icon"
    :style="{ '--app-accent': app.accent }"
    aria-hidden="true"
  >
    <img
      v-if="imageSource && !imageFailed"
      data-testid="app-icon-image"
      :src="imageSource"
      alt=""
      class="app-explorer-icon__image"
      loading="lazy"
      decoding="async"
      width="52"
      height="52"
      @error="handleImageError"
    >
    <span
      v-else-if="app.emoji"
      data-testid="app-icon-emoji"
      class="app-explorer-icon__emoji"
    >{{ app.emoji }}</span>
    <Icon
      v-else
      data-testid="app-icon-cloud"
      name="i-lucide-cloud"
      class="app-explorer-icon__cloud"
    />
  </span>
</template>

<style scoped>
.app-explorer-icon {
  position: relative;
  display: inline-grid;
  width: 3.25rem;
  height: 3.25rem;
  flex: 0 0 auto;
  place-items: center;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--app-accent) 22%, var(--ui-border-muted));
  border-radius: 1rem;
  background:
    linear-gradient(145deg, rgb(255 255 255 / 42%) 0%, rgb(255 255 255 / 6%) 45%, transparent 70%),
    color-mix(in srgb, var(--app-accent) 12%, var(--ui-bg-elevated));
  box-shadow:
    inset 0 1px 0 0 rgb(255 255 255 / 72%),
    inset 0 -1px 0 0 rgb(15 23 42 / 8%),
    0 6px 18px -8px color-mix(in srgb, var(--app-accent) 24%, transparent);
}

.dark .app-explorer-icon {
  background:
    linear-gradient(145deg, rgb(255 255 255 / 8%) 0%, rgb(255 255 255 / 1.5%) 42%, transparent 68%),
    color-mix(in srgb, var(--app-accent) 11%, var(--ui-bg-elevated));
  box-shadow:
    inset 0 1px 0 0 rgb(255 255 255 / 16%),
    inset 0 -1px 0 0 rgb(0 0 0 / 45%),
    0 8px 20px -10px rgb(0 0 0 / 65%);
}

.app-explorer-icon::after {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  box-shadow: inset 0 1px 0 0 rgb(255 255 255 / 55%);
  content: '';
}

.dark .app-explorer-icon::after {
  box-shadow: inset 0 1px 0 0 rgb(255 255 255 / 14%);
}

.app-explorer-icon__image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.app-explorer-icon__emoji {
  font-size: 1.75rem;
  line-height: 1;
}

.app-explorer-icon__cloud {
  width: 1.75rem;
  height: 1.75rem;
  color: var(--app-accent);
}
</style>
