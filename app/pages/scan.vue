<script setup lang="ts">
import MarketPanel from '~/components/apps/MarketPanel.vue'

useSeoMeta({ title: '扫一扫' })
const { busy, error, run } = useMarketAction()
const camera = ref<HTMLInputElement>()
const album = ref<HTMLInputElement>()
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
  <MarketPanel section="profile" title="扫一扫" description="在本机识别二维码，图片不会上传。" v-bind="{ error, busy }">
    <section class="mx-auto max-w-xl space-y-4 py-6 text-center">
      <div class="mx-auto grid size-16 place-items-center rounded-3xl bg-primary/10 text-primary">
        <Icon name="i-lucide-scan-qr-code" class="size-9" aria-hidden="true" />
      </div>
      <div>
        <h2>{{ busy ? '正在识别…' : '识别二维码' }}</h2>
        <p class="mt-2 text-sm text-muted">
          拍照或选择一张包含完整二维码的图片。
        </p>
      </div>
      <input ref="camera" type="file" hidden aria-label="拍摄二维码" capture="environment" accept="image/*" @change="scan">
      <input ref="album" type="file" hidden aria-label="从相册选择" accept="image/*" @change="scan">
      <div class="mx-auto grid max-w-sm gap-3 sm:grid-cols-2">
        <AppButton label="拍摄二维码" size="lg" icon="i-lucide-camera" :disabled="busy" @click="camera?.click()" />
        <AppButton label="从相册选择" size="lg" color="neutral" variant="outline" icon="i-lucide-image" :disabled="busy" @click="album?.click()" />
      </div>
      <AppStatusRegion politeness="polite">
        <div v-if="result" class="space-y-4 border-t border-default pt-5 text-left">
          <AppBadge label="识别成功" color="success" icon="i-lucide-circle-check" />
          <p class="break-all">
            {{ result }}
          </p>
          <AppButton v-if="link" :href="link" icon="i-lucide-link" label="打开链接" rel="noreferrer noopener" />
        </div>
      </AppStatusRegion>
    </section>
  </MarketPanel>
</template>
