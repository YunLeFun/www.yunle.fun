<script setup lang="ts">
import { liquidTile } from '~/components/ui/surface'
import { walletAssets } from '~/config/wallet-assets'
import { formatAiPointBalance } from '~/utils/ai-points'

const props = defineProps<{
  balances?: { coin: number | null, points: number | null }
  loading?: { coin: boolean, points: boolean }
  compact?: boolean
}>()
const emit = defineEmits<{ navigate: [] }>()

const entries = computed(() => walletAssets.map((item) => {
  const value = props.balances?.[item.asset]
  const pending = value == null && props.loading?.[item.asset]
  const format = item.asset === 'points' ? formatAiPointBalance : undefined
  const summary = value == null
    ? pending ? '加载中' : '余额暂不可用'
    : format ? `${format(value)} 点` : `${value.toLocaleString('zh-CN')} 云币`
  return { ...item, value, pending, format, labelText: props.balances ? `我的${item.label}，${summary}` : undefined }
}))
</script>

<template>
  <nav aria-label="钱包资产" class="grid" :class="compact ? 'grid-cols-2 gap-2' : balances ? 'grid-cols-2 gap-3' : 'gap-3 sm:grid-cols-2'">
    <NuxtLink
      v-for="item in entries" :key="item.to" :to="item.to"
      :class="[liquidTile, compact ? 'wallet-quick-asset rounded-[14px] p-2.5' : 'rounded-2xl p-3 sm:p-4']"
      class="group min-w-0 outline-none hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring motion-safe:transition motion-safe:hover:-translate-y-0.5"
      :data-asset="item.asset"
      :data-testid="compact ? item.asset === 'coin' ? 'account-wallet-link' : 'account-points-link' : undefined"
      :aria-label="item.labelText"
      @click="emit('navigate')"
    >
      <span class="flex flex-wrap items-center gap-2">
        <WalletAssetIcon :asset="item.asset" compact />
        <span class="text-sm font-semibold text-highlighted">{{ item.label }}</span>
        <Icon v-if="!compact" name="i-lucide-chevron-right" class="ml-auto hidden size-4 text-muted motion-safe:transition-transform sm:block motion-safe:group-hover:translate-x-0.5" aria-hidden="true" />
      </span>
      <template v-if="balances">
        <span class="block font-semibold tracking-tight text-primary tabular-nums [overflow-wrap:anywhere]" :class="compact ? 'mt-1 text-base' : 'mt-2 text-xl sm:text-2xl'">
          <AppCountUp
            v-if="item.value != null" :value="item.value" :format="item.format"
            :data-testid="`account-${item.asset}-balance`"
          />
          <AppSkeleton v-else-if="item.pending" class="my-1 h-4 w-14 max-w-full rounded" :data-testid="`account-${item.asset}-skeleton`" />
          <span v-else>—</span>
        </span>
        <span v-if="!compact" class="mt-1 block text-xs text-muted">{{ item.hint }}</span>
      </template>
      <span v-else class="mt-2 block text-sm leading-relaxed text-muted">{{ item.description }}</span>
    </NuxtLink>
  </nav>
</template>

<style scoped>
.wallet-quick-asset {
  --asset-tint: var(--ylf-accent-cyan-soft);
  background-image:
    var(--ylf-liquid-tile-sheen),
    linear-gradient(125deg, color-mix(in srgb, var(--asset-tint) 58%, transparent), transparent);
}

.wallet-quick-asset[data-asset='coin'] {
  --asset-tint: var(--ylf-accent-sun-soft);
}
</style>
