<script setup lang="ts">
import MarketPanel from '~/components/apps/MarketPanel.vue'
import { reportReasons } from '~/utils/marketReports'

const states = {
  open: { color: 'warning', icon: 'i-lucide-clock-3' },
  resolved: { color: 'success', icon: 'i-lucide-circle-check' },
  dismissed: { color: 'neutral', icon: 'i-lucide-circle-minus' },
} as const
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
  <MarketPanel title="我的举报" description="最近 50 条举报的处理进度" v-bind="{ busy, error }">
    <div v-if="busy" class="ylf-shimmer h-32 rounded-xl" />
    <AppButton v-else-if="error" icon="i-lucide-refresh-cw" variant="soft" label="重新加载" @click="load" />
    <div v-else-if="!reports.length" class="py-10 text-center">
      <Icon name="i-lucide-flag" class="mx-auto mb-3 size-8 text-muted" aria-hidden="true" />
      <h2>暂无举报记录</h2>
      <p class="mt-2 text-sm text-muted">
        你可以在应用详情页举报应用或评价。
      </p>
    </div>
    <section v-else class="min-w-0 divide-y divide-default">
      <article v-for="item in reports" :key="item._id" class="space-y-2 py-4 first:pt-0 last:pb-0">
        <div class="flex items-start justify-between gap-2">
          <h2 class="min-w-0">
            {{ item.appName || '未知应用' }} · {{ item.targetType === 'app' ? '应用' : '评价' }}
          </h2>
          <AppBadge v-bind="states[item.status]" :label="labels[item.status]" />
        </div>
        <p class="text-sm">
          {{ reportReasons[item.reason] }} {{ item.detail }}
        </p>
        <time class="block text-xs text-muted tabular-nums">
          {{ new Date(item.createdAt).toLocaleString('zh-CN') }}
        </time>
      </article>
    </section>
  </MarketPanel>
</template>
