<script setup lang="ts">
import MarketPanel from '~/components/apps/MarketPanel.vue'
import { reportReasons } from '~/utils/marketReports'

const labels = { open: '处理中', dismissed: '未采纳', resolved: '已处理' }
interface Report {
  _id: string
  appName?: string
  targetType: 'app' | 'review'
  detail?: string
  reason: keyof typeof reportReasons
  createdAt: number
  status: keyof typeof labels
}
useSeoMeta({ title: '我的举报' })
useRequireAuth()
const api = useMarket()
const { busy, error, run } = useMarketAction()
const reports = ref<Report[]>([])
function load() {
  run(async () => {
    const { data } = await api<{ data: { reports: Report[] } }>('reports')
    reports.value = data.reports
  })
}
onUserSession(load)
</script>

<template>
  <MarketPanel title="我的举报" description="查看最近 50 条应用和评价举报的处理进度。" v-bind="{ busy, error }">
    <div v-if="busy" class="ylf-shimmer h-32 rounded-xl" />
    <button v-else-if="error" class="action" @click="load">
      重新加载
    </button>
    <p v-else-if="!reports.length" class="ylf-card panel text-muted">
      暂无举报记录
    </p>
    <article v-for="item in reports" :key="item._id" class="ylf-card panel space-y-3">
      <div class="actions justify-between">
        <h2>{{ item.appName }} · {{ item.targetType === 'app' ? '应用' : '评价' }}</h2>
        <span class="rounded-full bg-primary/10 px-3 py-1 text-sm text-primary">{{ labels[item.status] }}</span>
      </div>
      <p class="break-words">
        {{ reportReasons[item.reason] }} {{ item.detail }}
      </p>
      <p class="text-sm text-muted">
        {{ new Date(item.createdAt).toLocaleString('zh-CN') }}
      </p>
    </article>
  </MarketPanel>
</template>
