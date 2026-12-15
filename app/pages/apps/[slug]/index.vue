<script setup lang="ts">
import AppDetailPage from '~/components/apps/AppDetailPage.vue'

definePageMeta({ layout: 'default' })
</script>

<template>
  <AppDetailPage :key="$route.path" />
</template>
