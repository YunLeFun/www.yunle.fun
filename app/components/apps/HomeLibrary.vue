<script setup lang="ts">
import type { HomeLayout } from '~/composables/useCloudHome'

import type { AppRecord } from '~/types/app'
import MarketPanel from '~/components/apps/MarketPanel.vue'
import MarketDialog from '~/components/MarketDialog.vue'
import { isSafeHttpUrl } from '~/utils/app-detail'
import { getAppDetailPath } from '~/utils/appRoutes'

const { recent = false } = defineProps<{ recent?: boolean }>()
const title = recent ? '最近使用' : '云居'
useSeoMeta({ title })
useRequireAuth()
const { getOfficialApps, getMyApps, getMyWorkshops } = useApps()
const { read, write } = useCloudHome()
const { run, error, notice, busy } = useMarketAction()
const dialog = ref<InstanceType<typeof MarketDialog>>()
const home = ref<Awaited<ReturnType<typeof read>>>()
const catalog = ref<AppRecord[]>([])
const selected = ref('')
const query = ref('')
const layout = computed(() => home.value?.configuration)
const byId = computed(() => new Map(catalog.value.map(app => [app._id, app])))
const available = computed(() => catalog.value.filter(app => !layout.value?.installedApps.some(row => row.appId === app._id) && app.name.toLowerCase().includes(query.value.toLowerCase())))
const rows = computed(() => (recent ? layout.value?.recentApps : layout.value?.installedApps) || [])
function launchUrl(app?: AppRecord) {
  return app && (isSafeHttpUrl(app.websiteUrl) ? app.websiteUrl : getAppDetailPath(app))
}
function load() {
  run(async () => {
    const [state, apps, mine, workshops] = await Promise.all([read(), getOfficialApps(), getMyApps(), getMyWorkshops()])
    const all = [...apps, ...mine, ...workshops.joined.flatMap(group => group.apps)]
    catalog.value = [...new Map(all.map(app => [app._id, app])).values()]
    home.value = state
  })
}
onUserSession(load)
function change(fn: (draft: HomeLayout) => void) {
  run(async () => {
    if (!home.value)
      return
    const draft = structuredClone(toRaw(home.value.configuration))
    fn(draft)
    home.value = await write(home.value, draft)
    selected.value = ''
  }, '已同步到云居')
}
async function remove(id: string) {
  change((draft) => {
    if (recent) {
      draft.recentApps = draft.recentApps.filter(item => item.appId !== id)
      return
    }
    draft.installedApps = draft.installedApps.filter(item => item.appId !== id)
    draft.dockApps = draft.dockApps.filter(item => item.appId !== id)
  })
}
function launch(id: string) {
  if (!byId.value.has(id))
    return
  change((draft) => {
    draft.recentApps = [{ appId: id, usedAt: Date.now() }, ...draft.recentApps.filter(item => item.appId !== id)].slice(0, 100)
  })
}
function pinned(id: string) {
  return layout.value?.dockApps.some(row => row.appId === id)
}
function toggle(id: string) {
  change((draft) => {
    if (pinned(id))
      draft.dockApps = draft.dockApps.filter(row => row.appId !== id)
    else if (draft.dockApps.length < 4)
      draft.dockApps.push({ appId: id })
    else throw new Error('常用栏最多放 4 个应用。')
  })
}
async function group(id: string) {
  const old = layout.value?.folders.find(folder => folder.appIds.includes(id))
  const name = (await dialog.value?.ask('输入文件夹名称，留空可移回云居首页', old?.name || ''))?.trim()
  if (name === undefined || name === old?.name)
    return
  change((draft) => {
    if (name.length > 40)
      throw new Error('文件夹名称最多 40 个字。')
    for (const folder of draft.folders)
      folder.appIds = folder.appIds.filter(key => key !== id)
    if (name) {
      const dest = draft.folders.find(folder => folder.name === name)
      if (dest)
        dest.appIds.push(id)
      else draft.folders.push({ id: crypto.randomUUID(), name, appIds: [id] })
    }
  })
}
async function clearRecent() {
  if (await dialog.value?.ask('清空所有设备的最近使用记录？'))
    change((draft) => { draft.recentApps = [] })
}
</script>

<template>
  <MarketPanel :title="title" description="在网页与客户端之间同步你的应用和使用记录。" v-bind="{ busy, error, notice }">
    <button v-if="error" class="action" @click="load">
      重新加载云居
    </button>
    <div v-if="!layout && !error" class="ylf-shimmer h-40 rounded-2xl" />
    <template v-if="layout">
      <form v-if="!recent" class="ylf-card panel grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]" @submit.prevent="change(draft => draft.installedApps.push({ appId: selected }))">
        <label>查找应用<input v-model.trim="query" placeholder="输入名称" @input="selected = ''"></label>
        <label>添加到云居<select v-model="selected" required><option value="">选择应用</option><option v-for="app in available" :key="app._id" :value="app._id">{{ app.name }}</option></select></label>
        <button class="action primary" :disabled="busy || !selected">
          添加应用
        </button>
      </form>
      <section class="ylf-card panel space-y-4">
        <div class="actions justify-between">
          <h2>{{ recent ? '使用记录' : '我的云居' }} · {{ rows.length }}</h2>
          <button v-if="recent && rows.length" class="action" :disabled="busy" @click="clearRecent">
            清空记录
          </button>
          <NuxtLink to="/explore" class="text-primary">浏览应用 →</NuxtLink>
        </div>
        <p v-if="!rows.length" class="py-8 text-center text-muted">
          {{ recent ? '打开过的应用会显示在这里。' : '选择喜欢的应用，添加到你的云居。' }}
        </p>
        <div v-for="row in rows" :key="row.appId" class="actions justify-between border-t border-default pt-4">
          <a :href="launchUrl(byId.get(row.appId))" target="_blank" rel="noopener noreferrer" class="break-all font-medium" @click="launch(row.appId)">
            {{ byId.get(row.appId)?.emoji || '☁️' }} {{ byId.get(row.appId)?.name || row.appId }}
          </a>
          <div class="actions">
            <template v-if="!recent">
              <button class="action" :disabled="busy" @click="group(row.appId)">
                {{ layout.folders.find(f => f.appIds.includes(row.appId))?.name || '整理' }}
              </button>
              <button class="action" :disabled="busy" @click="toggle(row.appId)">
                {{ pinned(row.appId) ? '取消常用' : '设为常用' }}
              </button>
            </template>
            <button class="action" :disabled="busy" @click="remove(row.appId)">
              移除
            </button>
          </div>
        </div>
      </section>
    </template>
    <MarketDialog ref="dialog" />
  </MarketPanel>
</template>
