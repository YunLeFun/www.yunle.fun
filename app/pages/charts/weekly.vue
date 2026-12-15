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
  <MarketPanel title="本周热门" description="看看大家这周都在用什么。" v-bind="{ busy, error }">
    <section class="ylf-card panel space-y-3">
      <div v-if="busy" class="ylf-shimmer h-28 rounded-xl" />
      <button v-else-if="error" class="action" @click="load">
        重新加载
      </button>
      <div v-else-if="!items.length" class="space-y-4 py-10 text-center">
        <Icon name="i-lucide-trophy" class="mx-auto block size-10 text-amber-500" />
        <h2>本周榜单尚未发布</h2>
        <NuxtLink class="inline-block text-primary" to="/explore">先去浏览全部应用 →</NuxtLink>
      </div>
      <div v-for="item in items" :key="item.rank" class="flex items-center gap-4">
        <strong class="text-2xl text-primary">{{ item.rank }}</strong>
        <AppSurfaceList class="min-w-0 flex-1" :apps="[item.app]" compact />
      </div>
    </section>
  </MarketPanel>
</template>
