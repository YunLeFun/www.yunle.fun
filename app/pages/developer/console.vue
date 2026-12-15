<script setup lang="ts">
import MarketPanel from '~/components/apps/MarketPanel.vue'

useSeoMeta({ title: '网页诊断', robots: 'noindex' })
const events = ref<{ time: string, level: string, name: string }[]>([])
const paused = ref(false)
const filter = ref('')
const visible = computed(() => events.value.filter(row => !filter.value || row.level === filter.value))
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
  <MarketPanel title="网页诊断" description="最近 100 条本页事件，仅保存在当前页面。请求只显示主机名与耗时。" v-bind="{ notice, error }">
    <section class="ylf-card panel space-y-4">
      <div class="actions">
        <label>事件<select v-model="filter"><option value="">全部</option><option>网络</option><option>请求</option><option>错误</option></select></label>
        <button class="action" @click="paused = !paused">
          {{ paused ? '继续' : '暂停' }}
        </button>
        <button class="action" @click="copy">
          复制
        </button>
        <button class="action" @click="events = []">
          清空
        </button>
      </div>
      <p v-for="(row, index) in visible" :key="index" class="break-all font-mono text-sm">
        {{ row.time }} · {{ row.level }} · {{ row.name }}
      </p>
    </section>
  </MarketPanel>
</template>
