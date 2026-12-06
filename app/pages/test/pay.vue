<script setup lang="ts">
useHead({ title: '支付测试已下线 - 云乐坊' })
</script>

<template>
  <AppContainer class="py-12 max-w-xl">
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold">
          支付测试
        </h1>
        <p class="text-sm text-muted mt-1">
          测试订单接口（createTestOrder）已下线
        </p>
      </div>

      <div class="rounded-xl border border-default p-6 space-y-4">
        <p class="text-sm text-muted">
          广州统一网关不再支持任意金额测试单。请使用正式充值或会员购买流程进行支付验收。
        </p>
        <div class="flex flex-wrap gap-3">
          <AppButton to="/wallet">
            前往钱包充值
          </AppButton>
          <AppButton color="neutral" variant="outline" to="/">
            返回首页
          </AppButton>
        </div>
      </div>
    </div>
  </AppContainer>
</template>
