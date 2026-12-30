<script setup lang="ts">
defineProps<{ form: string }>()
const color = defineModel<string>({ required: true })
const presets = [
  ['蓝色', '#007AFF'],
  ['紫色', '#8054F6'],
  ['绿色', '#10B981'],
  ['橙色', '#FF9500'],
  ['红色', '#F04444'],
  ['粉色', '#EC4899'],
] as const
const validColor = computed(() => /^#[0-9a-f]{6}$/i.test(color.value) ? color.value.toUpperCase() : '#007AFF')
</script>

<template>
  <div class="editor-color flex min-w-0 items-center">
    <label for="app-theme-color" class="editor-color__label text-sm font-medium">主题色</label>
    <div class="market-control flex h-9 shrink-0 items-center border pr-2">
      <label class="relative grid h-full w-8 shrink-0 cursor-pointer place-items-center">
        <span class="size-4 rounded-[5px] shadow-[inset_0_0_0_1px_#80808040]" :style="{ backgroundColor: validColor }" />
        <input
          type="color" aria-label="选择自定义颜色" :value="validColor"
          class="absolute inset-0 size-full cursor-pointer opacity-0"
          @input="color = ($event.target as HTMLInputElement).value.toUpperCase()"
        >
      </label>
      <input
        id="app-theme-color" v-model.trim="color" data-slot="theme-color" :form="form"
        class="w-[7.3ch] min-w-0 bg-transparent font-mono text-sm uppercase outline-none"
        required maxlength="7" pattern="#[a-fA-F0-9]{6}" title="请输入 # 开头的六位十六进制颜色值"
        autocomplete="off" spellcheck="false"
      >
    </div>
    <div class="editor-presets grid max-w-44 flex-1 grid-cols-6" role="group" aria-label="预设主题色">
      <button
        v-for="[name, value] in presets" :key="value" type="button"
        class="group grid h-11 place-items-center rounded-lg"
        :aria-label="name" :aria-pressed="color.toUpperCase() === value"
        @click="color = value"
      >
        <span
          class="size-4 rounded-full bg-current outline-offset-2 group-hover:outline-1 group-aria-pressed:outline-2 group-aria-pressed:outline-foreground/75"
          :style="{ color: value }"
        />
      </button>
    </div>
  </div>
</template>

<style scoped>
.editor-color {
  gap: clamp(0.375rem, 2.75cqi, 1rem);
}

@container (20.25rem <= width < 26.25rem) {
  .editor-color__label {
    position: absolute;
    width: 1px;
    height: 1px;
    clip-path: inset(50%);
    overflow: hidden;
  }
}

@container (width < 20.25rem) {
  .editor-color {
    display: contents;
  }

  .editor-presets {
    grid-area: 2 / 1 / 3 / -1;
    max-width: none;
  }
}
</style>
