<script setup lang="ts">
const props = defineProps<{
  name: string
  tagline: string
  emoji: string
  color: string
  icon?: string
}>()

// Keep the preview readable while a hex value is being typed.
const tint = computed(() => /^#[\da-f]{6}$/i.test(props.color) ? props.color : '#007AFF')
const failedIcon = ref<string>()
const waves = Array.from({ length: 20 }, (_, i) => ({
  top: `M${185 + i * 8} -6 C${276 + i * 4} 0 307 ${77 - i * 2.8} 380 ${52 - i * 0.4} S462 ${-6 + i * 4.5} 495 ${-24 + i * 6.6}`,
  bottom: `M-8 ${120 + i * 5} C64 ${145 + i * 3.8} 80 ${205 - i * 1.7} 158 ${180 + i * 0.8} S245 ${160 + i * 4} 350 216`,
}))
</script>

<template>
  <div class="editor-preview" :style="{ '--preview-tint': tint }" role="group" aria-label="应用预览">
    <svg
      class="editor-preview__waves" viewBox="0 0 480 208" preserveAspectRatio="none"
      aria-hidden="true" fill="none" stroke="currentColor" stroke-width="0.9"
    >
      <path v-for="(wave, i) in waves" :key="i" :d="wave.top + wave.bottom" />
    </svg>
    <img v-if="icon && icon !== failedIcon" :src="icon" alt="" referrerpolicy="no-referrer" class="editor-preview__icon" @error="failedIcon = icon">
    <span v-else class="editor-preview__icon" aria-hidden="true">{{ emoji || '📱' }}</span>
    <div class="min-w-0">
      <strong class="block truncate text-lg font-semibold sm:text-xl lg:text-[1.375rem]">{{ name || '应用名称' }}</strong>
      <p v-if="tagline" class="mt-1 line-clamp-2 text-sm leading-snug text-white/85">
        {{ tagline }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.editor-preview {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  gap: clamp(0.875rem, 1.4vw, 1.25rem);
  min-height: clamp(6rem, 23vw, 9.5rem);
  padding: 1rem 6%;
  overflow: hidden;
  border-radius: 1rem;
  background: color-mix(in srgb, var(--preview-tint) 15%, #020717);
  color: white;
}

.editor-preview__waves {
  position: absolute;
  inset: 0;
  z-index: -1;
  width: 100%;
  height: 100%;
  color: color-mix(in srgb, var(--preview-tint) 92%, white);
  opacity: 0.85;
  filter: drop-shadow(0 0 4px currentColor);
  mask-image:
    linear-gradient(145deg, transparent 30%, black 75%, transparent),
    linear-gradient(325deg, transparent 40%, black 78%, transparent);
}

.editor-preview__icon {
  display: grid;
  flex: none;
  place-items: center;
  width: clamp(3.25rem, 4.8vw, 4.5rem);
  aspect-ratio: 1;
  object-fit: cover;
  white-space: nowrap;
  overflow: hidden;
  border-radius: 24%;
  background: linear-gradient(150deg, color-mix(in srgb, var(--preview-tint) 76%, white), var(--preview-tint));
  box-shadow:
    inset 0 1px 0 #ffffff30,
    0 6px 16px #0003;
  font-size: clamp(1.75rem, 2.6vw, 2.375rem);
}

@media (min-width: 56rem) {
  .editor-preview {
    min-height: clamp(9.5rem, 14vw, 13rem);
    padding-inline: 9%;
  }
}
</style>
