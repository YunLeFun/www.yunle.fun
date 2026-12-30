<script setup lang="ts">
import type { WorkshopPublicInfo } from '~/types/app'

import MarketPanel from '~/components/apps/MarketPanel.vue'
import MarketDialog from '~/components/MarketDialog.vue'

interface Member { userUid: string, userName?: string }
interface Management { workshop: WorkshopPublicInfo, pending: Member[], guests: Member[], blocked: Member[] }
const icons: Record<string, string> = {
  approve: 'i-lucide-check',
  reject: 'i-lucide-x',
  block: 'i-lucide-ban',
  unblock: 'i-lucide-shield-check',
  remove: 'i-lucide-user-minus',
}
const groups = [
  { key: 'pending', title: '申请加入', actions: { approve: '通过', reject: '拒绝', block: '屏蔽' } },
  { key: 'guests', title: '工坊成员', actions: { remove: '移除', block: '屏蔽' } },
  { key: 'blocked', title: '已屏蔽', actions: { unblock: '取消屏蔽' } },
] as const
useSeoMeta({ title: '个人工坊' })
useRequireAuth()
const api = useMarket()
const { run, busy, error, notice } = useMarketAction()
const dialog = ref<InstanceType<typeof MarketDialog>>()
const mine = ref<Management | null>()
const joined = ref<WorkshopPublicInfo[]>([])
const code = ref('')
const form = reactive({ name: '', description: '', joinPolicy: 'approval', status: 'active' })
async function load() {
  const [owner, member] = await Promise.all([
    api<{ management: Management | null }>('workshops/mine'),
    api<{ items: WorkshopPublicInfo[] }>('workshops/joined'),
  ])
  mine.value = owner.management
  joined.value = member.items
  if (mine.value) {
    const { name, description, joinPolicy, status } = mine.value.workshop
    Object.assign(form, { name, description: description || '', joinPolicy, status })
  }
}
onUserSession(() => run(load))
function save() {
  run(async () => {
    const id = mine.value?.workshop._id
    await api(id ? `workshops/${id}` : 'workshops', { method: id ? 'PATCH' : 'POST', body: { ...form } })
    await load()
  }, '工坊已保存')
}
async function decide(member: Member, decision: string, label: string) {
  if (!await dialog.value?.ask(`确认${label}「${member.userName || member.userUid}」？`))
    return
  run(async () => {
    await api(`workshops/${mine.value!.workshop._id}/members/${encodeURIComponent(member.userUid)}`, { body: { decision } })
    const updated = await api<{ management: Management }>('workshops/mine')
    mine.value = updated.management
  }, '成员名单已更新')
}
function invite() {
  run(() => navigator.clipboard.writeText(`https://www.yunle.fun/workshops/${mine.value!.workshop._id}`), '已复制邀请链接')
}
</script>

<template>
  <MarketPanel title="个人工坊" v-bind="{ busy, notice, error }">
    <div v-if="mine === undefined" class="min-w-0">
      <AppButton v-if="error" label="重新加载" icon="i-lucide-refresh-cw" variant="soft" @click="run(load)" />
      <span v-else>正在加载工坊…</span>
    </div>
    <div v-else class="grid items-start gap-7 md:grid-cols-2 lg:gap-14">
      <form class="min-w-0 space-y-4" @submit.prevent="save">
        <h2 class="flex items-center gap-3">
          {{ mine ? '管理工坊' : '开启工坊' }}
          <span v-if="mine" class="text-sm font-normal text-muted">#{{ mine.workshop._id }}</span>
        </h2>
        <div v-if="mine" class="actions">
          <AppButton :to="`/workshops/${mine.workshop._id}`" variant="soft" size="sm" icon="i-lucide-layout-grid" label="查看作品" />
          <AppButton label="复制邀请链接" size="sm" icon="i-lucide-copy" variant="outline" color="neutral" :disabled="busy" @click="invite" />
        </div>
        <AppFormField label="工坊名称" required>
          <AppInput v-model.trim="form.name" required maxlength="40" placeholder="我的创作空间" :disabled="busy" />
        </AppFormField>
        <AppFormField label="简介">
          <AppTextarea v-model.trim="form.description" maxlength="200" rows="3" :disabled="busy" />
        </AppFormField>
        <div class="grid gap-3" :class="{ 'grid-cols-2': mine }">
          <AppFormField label="加入方式">
            <AppSelect
              v-model="form.joinPolicy" :disabled="busy"
              :items="[{ value: 'approval', label: '需要审批' }, { value: 'open', label: '直接加入' }, { value: 'closed', label: '停止加入' }]"
            />
          </AppFormField>
          <AppFormField v-if="mine" label="工坊状态">
            <AppSelect
              v-model="form.status" :disabled="busy"
              :items="[{ value: 'active', label: '开放作品' }, { value: 'disabled', label: '停用工坊' }]"
            />
          </AppFormField>
        </div>
        <AppButton type="submit" :icon="mine ? 'i-lucide-save' : 'i-lucide-plus'" :label="mine ? '保存设置' : '创建个人工坊'" :disabled="busy" />
      </form>
      <div class="min-w-0 space-y-4">
        <section class="min-w-0 space-y-4">
          <h2>已加入的工坊</h2>
          <p v-if="!joined.length" class="text-sm text-muted">
            还没有加入工坊。输入邀请码查看作品和加入方式。
          </p>
          <NuxtLink v-for="item in joined" :key="item._id" class="flex items-center gap-2 rounded-xl py-2 hover:text-primary" :to="`/workshops/${item._id}`">
            <Icon name="i-lucide-store" class="size-5 shrink-0 text-primary" aria-hidden="true" />
            <span class="min-w-0 truncate">{{ item.name }}<small class="block truncate text-muted">{{ item.ownerName }}</small></span>
            <Icon name="i-lucide-chevron-right" class="ml-auto size-4 shrink-0" aria-hidden="true" />
          </NuxtLink>
          <form class="flex items-end gap-2" @submit.prevent="navigateTo(`/workshops/${code.toUpperCase()}`)">
            <AppFormField label="工坊邀请码">
              <AppInput v-model.trim="code" autocapitalize="characters" spellcheck="false" required pattern="[2-9A-HJ-KM-NP-Za-hj-km-np-z]{6}" maxlength="6" placeholder="输入 6 位邀请码" />
            </AppFormField>
            <AppButton type="submit" icon="i-lucide-search" variant="soft" label="查看工坊" />
          </form>
        </section>
        <section v-if="mine" class="divide-y divide-default border-t border-default">
          <div v-for="g in groups" :key="g.key" class="space-y-3 py-4 last:pb-0">
            <h2 class="flex items-center gap-2">
              {{ g.title }}
              <span class="text-base font-normal text-muted tabular-nums">{{ mine[g.key].length }}</span>
            </h2>
            <div v-for="member in mine[g.key]" :key="member.userUid" class="flex flex-wrap items-center justify-between gap-2">
              <p class="min-w-0 break-all">
                {{ member.userName || member.userUid }}
              </p>
              <div class="actions">
                <AppButton v-for="(label, action) in g.actions" :key="action" size="sm" variant="soft" :icon="icons[String(action)]" :color="['block', 'remove'].includes(String(action)) ? 'error' : action === 'reject' ? 'neutral' : 'primary'" :label="label" :disabled="busy" @click="decide(member, String(action), label)" />
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
    <MarketDialog ref="dialog" />
  </MarketPanel>
</template>
