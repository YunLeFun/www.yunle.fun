<script setup lang="ts">
const props = defineProps<{
  title: string
  description: string
  empty: string
  hint?: string
  loading: boolean
  loadingMore?: boolean
  error?: string | null
  hasMore: boolean
  rows: {
    id: string
    name: string
    appId?: string
    createdAt: number
    amount: string
    incoming: boolean
    balance: string
    exchange: boolean
  }[]
}>()
const emit = defineEmits<{ refresh: [], loadMore: [] }>()
const apps: Record<string, string> = {
  'advjs-studio': 'ADV.JS Studio',
  'yunle-wallet': '我的钱包',
  'yunlefun-ai': '云乐坊 AI',
  'yunle': '云乐坊',
}
const date = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})
</script>

<template>
  <section class="space-y-4" :aria-label="title">
    <div class="flex items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">
          {{ title }}
        </h2>
        <p class="mt-1 text-xs text-muted">
          {{ description }}
        </p>
      </div>
      <AppButton variant="ghost" color="neutral" size="sm" icon="i-lucide-refresh-cw" :loading="loading" :disabled="loadingMore" @click="emit('refresh')">
        刷新
      </AppButton>
    </div>
    <div v-if="error" class="rounded-xl border border-error/30 bg-error/8 px-4 py-3 text-sm text-error" role="alert">
      {{ error }}
    </div>
    <WalletRowsSkeleton v-if="!rows.length && loading" :label="`正在加载${title}`" />
    <div v-else-if="!rows.length && !error" class="ylf-empty-state rounded-2xl py-12 text-center text-muted">
      <span class="ylf-empty-cloud ylf-bob" aria-hidden="true">
        <Icon name="i-lucide-receipt-text" class="size-6" />
      </span>
      <p>{{ empty }}</p>
      <p v-if="hint" class="mt-1 text-xs">
        {{ hint }}
      </p>
    </div>
    <ul v-else-if="rows.length" class="ylf-surface divide-y divide-default overflow-hidden rounded-2xl">
      <li
        v-for="(row, i) in props.rows" :key="row.id"
        class="ylf-rise flex items-center justify-between gap-3 px-3 py-3 transition-colors hover:bg-elevated/60 sm:px-4"
        :style="{ '--i': Math.min(i % 20, 8) * 0.5 }"
      >
        <div class="flex min-w-0 items-center gap-3">
          <span class="grid size-9 shrink-0 place-items-center rounded-xl" :class="row.exchange ? 'bg-primary/10 text-primary' : row.incoming ? 'bg-success/12 text-success' : 'bg-elevated text-dimmed'">
            <Icon :name="row.exchange ? 'i-lucide-arrow-right-left' : row.incoming ? 'i-lucide-arrow-down-left' : 'i-lucide-arrow-up-right'" class="size-4" />
          </span>
          <div class="min-w-0 space-y-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="font-medium [overflow-wrap:anywhere]">{{ row.name }}</span>
              <AppBadge v-if="row.appId" color="neutral" variant="subtle" size="sm" class="max-w-full truncate">
                {{ apps[row.appId] || row.appId }}
              </AppBadge>
            </div>
            <time class="block text-xs text-muted">{{ date.format(row.createdAt) }}</time>
          </div>
        </div>
        <div class="max-w-[46%] shrink-0 text-right tabular-nums [overflow-wrap:anywhere]">
          <div class="font-semibold" :class="row.incoming ? 'text-success' : 'text-highlighted'">
            {{ row.amount }}
          </div>
          <div class="text-xs text-muted">
            {{ row.balance }}
          </div>
        </div>
      </li>
    </ul>
    <div v-if="hasMore && rows.length" class="text-center">
      <AppButton variant="outline" color="neutral" size="sm" :loading="loadingMore" :disabled="loading" @click="emit('loadMore')">
        加载更多
      </AppButton>
    </div>
  </section>
</template>
