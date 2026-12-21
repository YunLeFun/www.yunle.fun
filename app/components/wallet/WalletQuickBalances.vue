<script setup lang="ts">
const emit = defineEmits<{ navigate: [] }>()
const { coin, points, balances } = useWalletBalances()
const loading = computed(() => ({
  coin: coin.loading.value,
  points: points.loading.value,
}))
</script>

<template>
  <WalletAssetLinks compact :balances="balances" :loading="loading" @navigate="emit('navigate')" />
</template>
