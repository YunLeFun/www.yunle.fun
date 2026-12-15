<script setup lang="ts">
const open = ref(false)
const title = ref('')
const input = ref<string>()
let finish: ((result?: string) => void) | undefined
function ask(message: string, initial?: string) {
  title.value = message
  input.value = initial
  open.value = true
  return new Promise<string | undefined>((resolve) => {
    finish = resolve
  })
}
function close(value?: string) {
  finish?.(value)
  finish = undefined
  open.value = false
}
onBeforeUnmount(() => close())
defineExpose({ ask })
</script>

<template>
  <AppModal :open="open" :title="title" @update:open="!$event && close()">
    <form class="space-y-5 p-6" @submit.prevent="close(input ?? 'ok')">
      <h2 class="pr-6 text-lg font-semibold">
        {{ title }}
      </h2>
      <input v-if="input !== undefined" v-model="input" aria-label="文件夹名称" class="w-full rounded-xl border border-default p-3" maxlength="40">
      <div class="flex justify-end gap-3">
        <AppButton color="neutral" variant="outline" icon="i-lucide-x" label="取消" @click="close()" />
        <AppButton type="submit" icon="i-lucide-check" label="确认" />
      </div>
    </form>
  </AppModal>
</template>
