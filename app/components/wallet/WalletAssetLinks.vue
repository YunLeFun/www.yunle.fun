<script setup lang="ts">
import { liquidTile } from '~/components/ui/surface'
import { walletAssets } from '~/config/wallet-assets'
import { formatAiPointBalance } from '~/utils/ai-points'

defineProps<{
  balances?: { coin: number | null, points: number | null }
}>()
</script>

<template>
  <nav aria-label="钱包资产" class="grid gap-3" :class="balances ? 'grid-cols-2' : 'sm:grid-cols-2'">
    <NuxtLink
      v-for="item in walletAssets" :key="item.asset" :to="item.to"
      :class="liquidTile"
      class="group min-w-0 rounded-2xl p-3 outline-none hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring motion-safe:transition-colors sm:p-4"
    >
      <span class="flex flex-wrap items-center gap-2">
        <WalletAssetIcon :asset="item.asset" compact />
        <span class="text-sm font-semibold text-highlighted">{{ item.label }}</span>
        <Icon name="i-lucide-chevron-right" class="ml-auto hidden size-4 text-muted motion-safe:transition-transform sm:block motion-safe:group-hover:translate-x-0.5" aria-hidden="true" />
      </span>
      <template v-if="balances">
        <span class="mt-2 block text-xl font-semibold tracking-tight text-primary tabular-nums [overflow-wrap:anywhere] sm:text-2xl">
          <AppCountUp v-if="balances[item.asset] != null" :value="balances[item.asset]!" :format="item.asset === 'points' ? formatAiPointBalance : undefined" />
          <span v-else aria-label="余额暂不可用">—</span>
        </span>
        <span class="mt-1 block text-xs text-muted">{{ item.hint }}</span>
      </template>
      <span v-else class="mt-2 block text-sm leading-relaxed text-muted">{{ item.description }}</span>
    </NuxtLink>
  </nav>
</template>
