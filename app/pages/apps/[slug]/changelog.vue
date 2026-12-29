<script setup lang="ts">
import AppChangelogView from '~/components/apps/AppChangelogView.vue'

definePageMeta({ layout: 'default' })
</script>

<template>
  <AppChangelogView :key="$route.path" />
</template>
