<script setup lang="ts">
import MarketPanel from '~/components/apps/MarketPanel.vue'

useSeoMeta({ title: '扫一扫' })
const { busy, error, run } = useMarketAction()
const result = ref('')
const link = computed(() => {
  try {
    const url = new URL(result.value)
    if (url.protocol !== 'https:' || url.username || url.password)
      return ''
    const workshop = url.hostname === 'apps.yunle.fun' && url.pathname.match(/^\/w\/([2-9A-HJKMNP-Z]{6})$/i)
    return workshop ? `/workshops/${workshop[1]}` : url.href
  }
  catch {
    return ''
  }
})
function scan(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file)
    return
  result.value = ''
  run(async () => {
    const { default: decode } = await import('jsqr')
    const bitmap = await createImageBitmap(file)
    try {
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height))
      canvas.width = bitmap.width * scale
      canvas.height = bitmap.height * scale
      const context = canvas.getContext('2d')
      if (!context)
        throw new Error('浏览器不支持读取图片。')
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
      const qr = decode(pixels.data, pixels.width, pixels.height)
      if (!qr)
        throw new Error('未找到二维码，请重新拍摄或选择更清晰的图片。')
      result.value = qr.data
    }
    finally {
      bitmap.close()
    }
  })
}
</script>

<template>
  <MarketPanel title="扫一扫" description="图片仅在本机识别，确认内容后再打开链接。" v-bind="{ error, busy }">
    <section class="ylf-card panel space-y-5">
      <div class="grid gap-4 sm:grid-cols-2">
        <label>拍摄二维码<input type="file" capture="environment" accept="image/*" :disabled="busy" @change="scan"></label>
        <label>从相册选择<input type="file" accept="image/*" :disabled="busy" @change="scan"></label>
      </div>
      <p v-if="busy">
        正在识别…
      </p>
      <div v-if="result" class="space-y-4">
        <h2>识别结果</h2>
        <p class="break-all">
          {{ result }}
        </p>
        <a v-if="link" :href="link" class="action primary inline-block" rel="noreferrer noopener">打开链接</a>
      </div>
    </section>
  </MarketPanel>
</template>
