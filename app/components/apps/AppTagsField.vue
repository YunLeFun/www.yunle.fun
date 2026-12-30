<script setup lang="ts">
import { TagsInputInput, TagsInputItem, TagsInputItemDelete, TagsInputItemText, TagsInputRoot } from 'reka-ui'

defineProps<{ disabled?: boolean }>()
const tags = defineModel<string[]>({ required: true })
const id = useId()
const error = computed(() => {
  if (tags.value.length > 10)
    return '最多添加 10 个标签'
  if (tags.value.some(tag => tag.length > 24))
    return '每个标签最多 24 个字符'
  return ''
})

function reportValidity() {
  if (error.value)
    document.getElementById(id)?.focus()
  return !error.value
}

defineExpose({ reportValidity })
</script>

<template>
  <AppFormField :name="id" label="标签" :error="error">
    <TagsInputRoot
      :id="id" v-model="tags" :disabled="disabled" :delimiter="/[,，\s]+/" add-on-blur add-on-paste
      class="market-control editor-tags flex min-h-(--market-control-height) flex-wrap items-center gap-1 border py-1 sm:gap-1.5"
    >
      <TagsInputItem
        v-for="(tag, index) in tags" :key="tag" :value="tag" :model-index="index"
        :class="{ 'ring-1 ring-destructive': tag.length > 24 || index >= 10 }"
        class="flex min-w-0 items-center rounded-full bg-(--market-field) pl-2.5 text-[0.8125rem] text-highlighted data-[state=active]:bg-primary/15"
      >
        <TagsInputItemText class="truncate" />
        <TagsInputItemDelete
          :aria-label="`移除标签 ${tag}`"
          class="grid size-7 shrink-0 place-items-center rounded-full text-muted hover:bg-primary/10 hover:text-primary pointer-coarse:size-8"
        >
          <Icon name="i-lucide-x" aria-hidden="true" class="size-3.5" />
        </TagsInputItemDelete>
      </TagsInputItem>
      <TagsInputInput
        data-slot="tags-input" :aria-invalid="!!error" :aria-describedby="error ? `${id}-description` : undefined"
        class="h-7 min-w-11 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted"
        :placeholder="tags.length ? '添加' : '回车或逗号分隔，最多 10 个'"
      />
    </TagsInputRoot>
  </AppFormField>
</template>

<style scoped>
.market .editor-tags.market-control {
  background: transparent;
  border-radius: var(--market-radius);
  cursor: text;
}
</style>
