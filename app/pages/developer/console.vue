<script setup lang="ts">
import MarketPanel from '~/components/apps/MarketPanel.vue'

useSeoMeta({ title: '网页诊断', robots: 'noindex' })
const events = ref<{ time: string, level: string, name: string }[]>([])
const paused = ref(false)
const filter = ref('全部')
const visible = computed(() => events.value.filter(row => filter.value === '全部' || row.level === filter.value))
function record(level: string, name: string) {
  if (!paused.value)
    events.value = [{ time: new Date().toLocaleTimeString(), level, name }, ...events.value].slice(0, 100)
}
function connection() {
  record('网络', navigator.onLine ? '已连接' : '离线')
}
function fault(event: Event) {
  record('错误', event.type === 'error' ? '页面运行错误' : '异步操作异常')
}
let observer: PerformanceObserver | undefined
onMounted(() => {
  connection()
  window.addEventListener('online', connection)
  window.addEventListener('offline', connection)
  window.addEventListener('error', fault)
  window.addEventListener('unhandledrejection', fault)
  if ('PerformanceObserver' in window) {
    observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as PerformanceResourceTiming[]) {
        if (['fetch', 'xmlhttprequest'].includes(entry.initiatorType))
          record('请求', `${new URL(entry.name).hostname} · ${Math.round(entry.duration)} ms`)
      }
    })
    observer.observe({ type: 'resource', buffered: true })
  }
})
onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('online', connection)
  window.removeEventListener('offline', connection)
  window.removeEventListener('error', fault)
  window.removeEventListener('unhandledrejection', fault)
})
const { run, notice, error } = useMarketAction()
function copy() {
  run(() => navigator.clipboard.writeText(visible.value.map(row => Object.values(row).join(' ')).join('\n')), '已复制诊断记录')
}
</script>

<template>
  <MarketPanel section="profile" title="网页诊断" description="仅在本页保留最近 100 条事件。" v-bind="{ notice, error }">
    <section class="min-w-0 space-y-3">
      <div class="grid grid-cols-3 items-end gap-2 sm:grid-cols-[10rem_auto_auto_auto] sm:justify-start">
        <AppSelect v-model="filter" aria-label="事件" class="col-span-full sm:col-auto" :items="['全部', '网络', '请求', '错误']" />
        <AppButton :label="paused ? '继续' : '暂停'" :icon="paused ? 'i-lucide-play' : 'i-lucide-pause'" variant="soft" @click="paused = !paused" />
        <AppButton label="复制" color="neutral" variant="outline" icon="i-lucide-copy" :disabled="!visible.length" @click="copy" />
        <AppButton label="清空" color="error" variant="soft" icon="i-lucide-trash-2" :disabled="!events.length" @click="events = []" />
      </div>
      <p v-if="!visible.length" class="text-muted">
        暂无匹配事件
      </p>
      <div v-for="(row, index) in visible" :key="index" class="flex flex-wrap items-center gap-3 border-t border-default pt-3 text-sm">
        <time class="tabular-nums text-muted">{{ row.time }}</time>
        <AppBadge :label="row.level" :color="row.level === '错误' ? 'error' : row.level === '请求' ? 'info' : 'neutral'" />
        <span class="break-all font-mono">{{ row.name }}</span>
      </div>
    </section>
  </MarketPanel>
</template>
