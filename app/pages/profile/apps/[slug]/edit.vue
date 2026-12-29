<script setup lang="ts">
import AppEditPage from '~/components/apps/AppEditPage.vue'

definePageMeta({ layout: 'default' })
</script>

<template>
  <AppEditPage :key="$route.path" />
</template>
