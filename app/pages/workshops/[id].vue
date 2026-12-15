<script setup lang="ts">
import type { AppRecord, WorkshopAccess, WorkshopPublicInfo } from '~/types/app'

import AppSurfaceList from '~/components/apps/AppSurfaceList.vue'
import MarketPanel from '~/components/apps/MarketPanel.vue'
import MarketDialog from '~/components/MarketDialog.vue'

definePageMeta({ key: route => route.path })
useRequireAuth()
const id = String(useRoute().params.id).toUpperCase()
const api = useMarket()
const { busy, run, error, notice } = useMarketAction()
const dialog = ref<InstanceType<typeof MarketDialog>>()
const view = ref<{ workshop: WorkshopPublicInfo, access: WorkshopAccess, apps: AppRecord[] }>()
useSeoMeta({ title: () => view.value?.workshop.name || '工坊邀请', robots: 'noindex' })
async function load() {
  if (!/^[2-9A-HJKMNP-Z]{6}$/.test(id))
    throw new Error('请输入正确的 6 位工坊邀请码。')
  view.value = await api<NonNullable<typeof view.value>>(`workshops/${id}`)
}
onUserSession(() => run(load))
async function change(action: 'join' | 'leave') {
  if (action === 'leave' && !await dialog.value?.ask('退出后将无法查看工坊专属作品，确认退出？'))
    return
  run(async () => {
    await api(`workshops/${id}/${action}`, { body: {} })
    await load()
  })
}
</script>

<template>
  <MarketPanel :title="view?.workshop.name || '工坊邀请'" :description="view?.workshop.description || '查看工坊成员专属的作品。'" v-bind="{ busy, error, notice }">
    <section v-if="view" class="ylf-card panel space-y-5">
      <div class="actions justify-between">
        <h2>{{ view.workshop.ownerName }} · {{ id }}</h2>
        <NuxtLink v-if="view.access === 'owner'" class="action" to="/workshops">管理工坊</NuxtLink>
        <button v-else-if="view.access === 'active'" class="action" :disabled="busy" @click="change('leave')">
          退出工坊
        </button>
        <span v-else-if="view.access === 'pending'">等待坊主审批</span>
        <span v-else-if="view.access === 'blocked' || view.workshop.joinPolicy === 'closed' || view.workshop.status === 'disabled'">暂时无法加入</span>
        <button v-else class="action primary" :disabled="busy" @click="change('join')">
          {{ view.workshop.joinPolicy === 'open' ? '加入工坊' : '申请加入' }}
        </button>
      </div>
      <AppSurfaceList v-if="view.apps.length" :apps="view.apps" />
      <p v-else class="text-muted">
        暂无可见作品
      </p>
    </section>
    <p v-else-if="busy">
      正在读取工坊…
    </p>
    <MarketDialog ref="dialog" />
  </MarketPanel>
</template>
