<script setup lang="ts">
const props = defineProps<{ url: string }>()
const canvas = ref<HTMLCanvasElement>()
const failed = ref(false)

onMounted(async () => {
  try {
    const { default: QRCode } = await import('qrcode')
    if (canvas.value) {
      await QRCode.toCanvas(canvas.value, props.url, {
        width: 240,
        margin: 2,
        color: { dark: '#111827', light: '#FFFFFF' },
      })
    }
  }
  catch {
    failed.value = true
  }
})
</script>

<template>
  <p v-if="failed" class="text-sm text-error" role="alert">
    付款码加载失败，请关闭后重试。
  </p>
  <div v-else class="mx-auto w-fit max-w-full rounded-xl border border-default bg-white p-3">
    <canvas ref="canvas" class="block max-w-full" aria-label="微信支付二维码" />
  </div>
</template>

<style scoped>
canvas {
  height: auto !important;
}
</style>
