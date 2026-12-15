<script setup lang="ts">
import MarketPanel from '~/components/apps/MarketPanel.vue'

useSeoMeta({ title: '账号管理' })
useRequireAuth()
const { user } = useTcbAuth()
const auth = useYunleAuthClient()
const { run, busy, error } = useMarketAction()
function switchAccount() {
  run(() => auth.startLogin({ prompt: 'login select_account', redirect: '/profile' }))
}
</script>

<template>
  <MarketPanel title="账号管理" description="通过 YunLeFun ID 验证并切换账号。" v-bind="{ busy, error }">
    <section class="ylf-card panel space-y-4">
      <h2>{{ user?.nickname || user?.login }}</h2>
      <p class="text-sm text-muted">
        切换后，本窗口会使用新账号。请先保存未提交的编辑。
      </p>
      <div class="actions">
        <button class="action primary" :disabled="busy" @click="switchAccount">
          切换账号
        </button>
        <NuxtLink class="action" to="/settings">账号设置</NuxtLink>
        <NuxtLink class="action" to="/profile">个人中心</NuxtLink>
      </div>
    </section>
  </MarketPanel>
</template>
