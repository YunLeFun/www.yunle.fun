<script setup lang="ts">
import type { AiPointTransaction } from '~/types/ai-points'

import { formatAiPoints as formatPoints } from '~/utils/ai-points'

const props = defineProps<{
  transactions: readonly AiPointTransaction[]
  loading: boolean
  loadingMore: boolean
  error: string | null
  hasMore: boolean
}>()
const emit = defineEmits<{ refresh: [], loadMore: [] }>()

const TRANSACTION_NAMES: Record<string, string> = {
  adjust: '点数调整',
  grant: 'AI 点数发放',
  refund: '任务退款',
  release: '退回预留点数',
  reserve: '任务预留',
  settle: '任务结算',
}

function transactionName(transaction: AiPointTransaction): string {
  if (transaction.scope === 'coin-exchange' && transaction.type === 'grant')
    return '云币兑换'
  return TRANSACTION_NAMES[transaction.type] || transaction.type
}

function transactionAmount(transaction: AiPointTransaction): number {
  if (transaction.type === 'settle')
    return -Math.abs(transaction.chargedMicroPoints)
  return transaction.availableDelta
}

function transactionAmountLabel(transaction: AiPointTransaction): string {
  if (transaction.type === 'reserve')
    return `预留 ${formatPoints(Math.abs(transaction.reservedDelta))}`
  if (transaction.type === 'settle')
    return `实扣 ${formatPoints(Math.abs(transaction.chargedMicroPoints))}`
  const amount = transactionAmount(transaction)
  return `${amount > 0 ? '+' : ''}${formatPoints(amount)}`
}

const rows = computed(() => props.transactions.map(tx => ({
  id: tx.id,
  name: transactionName(tx),
  appId: tx.appId,
  createdAt: tx.createdAt,
  amount: transactionAmountLabel(tx),
  incoming: transactionAmount(tx) >= 0,
  balance: `可用 ${formatPoints(tx.availableAfter)}`,
  exchange: tx.scope === 'coin-exchange' && tx.type === 'grant',
})))
</script>

<template>
  <WalletLedger
    title="AI 点数明细"
    description="每次兑换、使用与退回，都有记录可查。"
    empty="暂无 AI 点数记录"
    hint="获得或使用 AI 点数后，记录会显示在这里。"
    :rows="rows"
    :error="error"
    :loading="loading"
    :loading-more="loadingMore"
    :has-more="hasMore"
    @refresh="emit('refresh')"
    @load-more="emit('loadMore')"
  />
</template>
