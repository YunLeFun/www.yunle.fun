<script setup lang="ts">
import MarketPanel from '~/components/apps/MarketPanel.vue'
import { accountLabel } from '~/utils/displayName'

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
  <MarketPanel section="profile" title="账号管理" description="使用 YunLeFun ID 切换账号。" v-bind="{ busy, error }">
    <section class="min-w-0 space-y-4">
      <h2>{{ accountLabel(user) }}</h2>
      <p class="text-sm text-muted">
        切换后，本窗口会使用新账号。请先保存未提交的编辑。
      </p>
      <div class="actions">
        <AppButton icon="i-lucide-users" label="切换账号" :loading="busy" @click="switchAccount" />
        <AppButton to="/settings" icon="i-lucide-settings" label="账号设置" variant="outline" color="neutral" />
        <AppButton to="/profile" icon="i-lucide-user-round" label="个人中心" variant="outline" color="neutral" />
      </div>
    </section>
  </MarketPanel>
</template>
