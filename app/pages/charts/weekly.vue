<script setup lang="ts">
import type { AppRecord } from '~/types/app'
import AppSurfaceList from '~/components/apps/AppSurfaceList.vue'
import MarketPanel from '~/components/apps/MarketPanel.vue'

useSeoMeta({ title: '本周热门' })
const api = useMarket()
const { getOfficialApps } = usePublicApps()
const { busy, error, run } = useMarketAction()
const items = ref<{ app: AppRecord, rank: number }[]>([])
function load() {
  run(async () => {
    const [data, apps] = await Promise.all([
      api<{ weeklyChart: { items: { appId: string, rank: number }[] } | null }>('catalog/discovery', { anonymous: true }),
      getOfficialApps(),
    ])
    items.value = (data.weeklyChart?.items || []).flatMap(({ appId, rank }) => {
      const app = apps.find(item => item._id === appId)
      return app ? [{ app, rank }] : []
    })
  })
}
onMounted(load)
</script>

<template>
  <MarketPanel title="本周热门" v-bind="{ busy, error }">
    <section class="min-w-0">
      <div v-if="busy" class="ylf-shimmer h-28 rounded-xl" />
      <AppButton v-else-if="error" icon="i-lucide-refresh-cw" variant="soft" label="重新加载" @click="load" />
      <div v-else-if="!items.length" class="space-y-4 py-10 text-center">
        <Icon name="i-lucide-trophy" class="mx-auto block size-10 text-amber-500" />
        <h2>本周榜单尚未发布</h2>
        <AppButton to="/apps" icon="i-lucide-compass" variant="soft" label="浏览应用" />
      </div>
      <ol v-else class="divide-y divide-default">
        <li v-for="item in items" :key="item.rank" :value="item.rank" class="flex items-center gap-2 py-1 first:pt-0 last:pb-0 sm:gap-4">
          <strong class="min-w-6 text-center text-lg tabular-nums" :class="item.rank <= 3 ? 'text-primary' : 'text-muted'">{{ item.rank }}</strong>
          <AppSurfaceList class="min-w-0 flex-1" :apps="[item.app]" compact />
        </li>
      </ol>
    </section>
  </MarketPanel>
</template>
