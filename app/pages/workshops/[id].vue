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
  <MarketPanel back="/workshops" back-label="返回个人工坊" :title="view?.workshop.name || '工坊邀请'" :description="view?.workshop.description || '查看工坊成员专属的作品。'" v-bind="{ busy, error, notice }">
    <section v-if="view" class="min-w-0 space-y-4">
      <div class="actions justify-between">
        <h2 class="flex flex-wrap items-center gap-2">
          {{ view.workshop.ownerName }}
          <AppBadge color="neutral" icon="i-lucide-hash" :label="id" />
        </h2>
        <AppButton v-if="view.access === 'owner'" to="/workshops" icon="i-lucide-settings" variant="soft" label="管理工坊" />
        <AppButton v-else-if="view.access === 'active'" icon="i-lucide-log-out" color="error" variant="soft" label="退出工坊" :disabled="busy" @click="change('leave')" />
        <AppBadge v-else-if="view.access === 'pending'" icon="i-lucide-clock-3" color="warning" label="等待坊主审批" />
        <AppBadge v-else-if="view.access === 'blocked' || view.workshop.joinPolicy === 'closed' || view.workshop.status === 'disabled'" color="neutral" icon="i-lucide-lock" label="暂时无法加入" />
        <AppButton v-else icon="i-lucide-user-plus" :label="view.workshop.joinPolicy === 'open' ? '加入工坊' : '申请加入'" :loading="busy" @click="change('join')" />
      </div>
      <AppSurfaceList v-if="view.apps.length" :apps="view.apps" />
      <p v-else class="text-muted">
        暂无可见作品
      </p>
    </section>
    <p v-else-if="busy">
      正在读取工坊…
    </p>
    <AppButton v-else-if="error" icon="i-lucide-refresh-cw" variant="soft" label="重新加载" @click="run(load)" />
    <MarketDialog ref="dialog" />
  </MarketPanel>
</template>
