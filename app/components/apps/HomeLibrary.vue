<script setup lang="ts">
import type { HomeLayout } from '~/composables/useCloudHome'

import type { AppRecord } from '~/types/app'
import MarketPanel from '~/components/apps/MarketPanel.vue'
import MarketDialog from '~/components/MarketDialog.vue'
import { resolveAppIconSrc } from '~/config/app-icons'
import { isSafeHttpUrl } from '~/utils/app-detail'
import { getAppDetailPath } from '~/utils/appRoutes'
import { indexHomeApps } from '~/utils/home-apps'

const { recent = false } = defineProps<{ recent?: boolean }>()
const title = recent ? '最近使用' : '云居'
useSeoMeta({ title })
useRequireAuth()
const { getOfficialApps, getMyApps, getMyWorkshops } = useApps()
const { read, write } = useCloudHome()
const { run, error, notice, busy } = useMarketAction()
const dialog = ref<InstanceType<typeof MarketDialog>>()
const home = ref<Awaited<ReturnType<typeof read>>>()
const catalog = shallowRef(indexHomeApps([], [], []))
const selected = ref('')
const query = ref('')
const layout = computed(() => home.value?.configuration)
const byReference = computed(() => catalog.value.byReference)
const installedIds = computed(() => new Set(layout.value?.installedApps.map(({ appId }) => byReference.value.get(appId)?._id ?? appId)))
const available = computed(() => catalog.value.apps.filter(app => !installedIds.value.has(app._id) && app.name.toLowerCase().includes(query.value.toLowerCase())))
const rows = computed(() => (recent ? layout.value?.recentApps : layout.value?.installedApps) || [])
const choices = computed(() => available.value.map(app => ({ value: app._id, label: app.name })))
function add() {
  const appId = selected.value
  if (appId && available.value.some(app => app._id === appId))
    change(draft => draft.installedApps.push({ appId }))
}
function launchUrl(app?: AppRecord) {
  return app && (isSafeHttpUrl(app.websiteUrl) ? app.websiteUrl : getAppDetailPath(app))
}
function load() {
  run(async () => {
    const [state, apps, mine, workshops] = await Promise.all([read(), getOfficialApps(), getMyApps(), getMyWorkshops()])
    catalog.value = indexHomeApps(apps, [...mine, ...workshops.joined.flatMap(group => group.apps)], state.configuration.applicationSources)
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
function folderName(id: string) {
  return layout.value?.folders.find(folder => folder.appIds.includes(id))?.name
}
function appIcon(id: string) {
  const app = byReference.value.get(id)
  return app && resolveAppIconSrc(app)
}
async function remove(id: string) {
  if (!recent && !await dialog.value?.ask(`从云居移除「${byReference.value.get(id)?.name || id}」？此操作会同步到其他设备。`))
    return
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
  if (!byReference.value.has(id))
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
  <MarketPanel :title="title" v-bind="{ busy, error, notice }">
    <template #count>
      <span v-if="layout" class="text-muted tabular-nums sm:text-lg">{{ rows.length }}</span>
    </template>
    <template #actions>
      <AppButton v-if="recent && rows.length" icon="i-lucide-trash-2" label="清空记录" size="sm" color="error" variant="soft" :disabled="busy" @click="clearRecent" />
      <AppButton v-else to="/apps" variant="soft" icon="i-lucide-compass" label="浏览应用" />
    </template>
    <AppButton v-if="error" label="重新加载云居" variant="soft" icon="i-lucide-refresh-cw" @click="load" />
    <div v-if="!layout && !error" class="ylf-shimmer h-40 rounded-2xl" />
    <template v-if="layout">
      <form v-if="!recent" class="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-3 sm:grid-cols-[1fr_1fr_auto]" @submit.prevent="add">
        <AppFormField label="查找应用" class="max-sm:col-span-full">
          <AppInput v-model.trim="query" type="search" icon="i-lucide-search" placeholder="输入名称" :disabled="busy" @input="selected = ''" />
        </AppFormField>
        <AppFormField label="添加到云居" required>
          <AppSelect v-model="selected" :items="choices" placeholder="选择应用" :disabled="busy || !choices.length" />
        </AppFormField>
        <AppButton type="submit" icon="i-lucide-plus" label="添加应用" :disabled="busy || !selected" />
        <p v-if="!available.length" class="col-span-full text-sm text-muted">
          {{ query ? '没有匹配的应用，试试其他名称。' : '暂无可添加的应用。' }}
        </p>
      </form>
      <section class="min-w-0 divide-y divide-default" :aria-label="recent ? '使用记录' : '我的云居'">
        <p v-if="!rows.length" class="py-8 text-center text-muted">
          {{ recent ? '打开过的应用会显示在这里。' : '选择喜欢的应用，添加到你的云居。' }}
        </p>
        <div v-for="row in rows" :key="row.appId" class="flex items-center justify-between gap-2 py-3 first:pt-0 sm:gap-3">
          <div class="flex min-w-0 flex-1 items-center gap-3">
            <span class="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-(--market-field)">
              <img v-if="appIcon(row.appId)" :src="appIcon(row.appId)" alt="" class="size-full object-cover">
              <span v-else-if="byReference.get(row.appId)?.emoji" aria-hidden="true" class="text-2xl">{{ byReference.get(row.appId)?.emoji }}</span>
              <Icon v-else name="i-lucide-box" class="size-5 text-muted" aria-hidden="true" />
            </span>
            <div class="min-w-0">
              <a v-if="byReference.has(row.appId)" :href="launchUrl(byReference.get(row.appId))" target="_blank" rel="noopener noreferrer" class="block truncate font-medium hover:text-primary" @click="launch(row.appId)">
                {{ byReference.get(row.appId)?.name }}
              </a>
              <span v-else class="block truncate text-sm text-muted">应用暂不可用</span>
              <p v-if="!recent && folderName(row.appId)" class="truncate text-sm text-muted">
                {{ folderName(row.appId) }}
              </p>
              <p v-if="'usedAt' in row && typeof row.usedAt === 'number' && row.usedAt" class="truncate text-xs text-muted">
                {{ new Date(row.usedAt).toLocaleString('zh-CN') }}
              </p>
            </div>
          </div>
          <div class="flex shrink-0 sm:gap-2" role="group" :aria-label="byReference.get(row.appId)?.name || '应用操作'">
            <template v-if="!recent">
              <AppButton size="sm" icon="i-lucide-folder" title="整理" variant="ghost" class="text-muted max-sm:size-11" :disabled="busy" @click="group(row.appId)">
                <span class="max-sm:sr-only">整理</span>
              </AppButton>
              <AppButton
                size="sm" :icon="pinned(row.appId) ? 'i-lucide-pin-off' : 'i-lucide-pin'"
                :aria-pressed="pinned(row.appId)" :title="pinned(row.appId) ? '取消常用' : '设为常用'"
                variant="ghost" class="text-muted aria-pressed:text-primary max-sm:size-11"
                :disabled="busy" @click="toggle(row.appId)"
              >
                <span class="max-sm:sr-only">{{ pinned(row.appId) ? '取消常用' : '设为常用' }}</span>
              </AppButton>
            </template>
            <AppButton size="sm" icon="i-lucide-trash-2" title="移除" variant="ghost" class="text-muted hover:text-error max-sm:size-11" :disabled="busy" @click="remove(row.appId)">
              <span class="max-sm:sr-only">移除</span>
            </AppButton>
          </div>
        </div>
      </section>
    </template>
    <MarketDialog ref="dialog" />
  </MarketPanel>
</template>
