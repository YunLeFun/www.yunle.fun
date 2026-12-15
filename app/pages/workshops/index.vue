<script setup lang="ts">
import type { WorkshopPublicInfo } from '~/types/app'

import MarketPanel from '~/components/apps/MarketPanel.vue'
import MarketDialog from '~/components/MarketDialog.vue'

interface Member { userUid: string, userName?: string }
interface Management { workshop: WorkshopPublicInfo, pending: Member[], guests: Member[], blocked: Member[] }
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
  <MarketPanel title="个人工坊" description="向指定成员分享作品，管理邀请和访问权限。" v-bind="{ busy, notice, error }">
    <div v-if="mine === undefined" class="ylf-card panel">
      <button v-if="error" class="action" @click="run(load)">
        重试
      </button>
      <span v-else>正在加载工坊…</span>
    </div>
    <div v-else class="grid items-start gap-5 md:grid-cols-2">
      <form class="ylf-card panel space-y-4" @submit.prevent="save">
        <h2>{{ mine ? '管理工坊' : '开启工坊' }}</h2>
        <div v-if="mine" class="actions">
          <NuxtLink class="text-primary" :to="`/workshops/${mine.workshop._id}`">查看作品 · {{ mine.workshop._id }}</NuxtLink>
          <button class="action" type="button" :disabled="busy" @click="invite">
            复制邀请链接
          </button>
        </div>
        <label>工坊名称<input v-model.trim="form.name" required maxlength="40" placeholder="我的创作空间"></label>
        <label>简介<textarea v-model.trim="form.description" maxlength="200" rows="3" /></label>
        <label>加入方式<select v-model="form.joinPolicy"><option value="approval">需要审批</option><option value="open">直接加入</option><option value="closed">停止加入</option></select></label>
        <label v-if="mine">工坊状态<select v-model="form.status"><option value="active">开放作品</option><option value="disabled">停用工坊</option></select></label>
        <button class="action primary" :disabled="busy">
          {{ mine ? '保存设置' : '创建个人工坊' }}
        </button>
      </form>
      <div class="space-y-5">
        <section class="ylf-card panel space-y-4">
          <h2>已加入的工坊</h2>
          <NuxtLink v-for="item in joined" :key="item._id" class="block text-primary" :to="`/workshops/${item._id}`">{{ item.name }} · {{ item.ownerName }} →</NuxtLink>
          <form class="space-y-3" @submit.prevent="navigateTo(`/workshops/${code.toUpperCase()}`)">
            <label>工坊邀请码<input v-model.trim="code" required pattern="[2-9A-HJ-KM-NP-Za-hj-km-np-z]{6}" maxlength="6" placeholder="输入 6 位邀请码"></label>
            <button class="action">
              查看工坊
            </button>
          </form>
        </section>
        <section v-if="mine" class="ylf-card panel space-y-5">
          <div v-for="g in groups" :key="g.key" class="space-y-3">
            <h2>{{ g.title }} · {{ mine[g.key].length }}</h2>
            <div v-for="member in mine[g.key]" :key="member.userUid" class="space-y-2">
              <p class="break-all">
                {{ member.userName || member.userUid }}
              </p>
              <div class="actions">
                <button v-for="(label, action) in g.actions" :key="action" class="action" :disabled="busy" @click="decide(member, String(action), label)">
                  {{ label }}
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
    <MarketDialog ref="dialog" />
  </MarketPanel>
</template>
