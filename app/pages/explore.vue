<script setup lang="ts">
definePageMeta({ layout: 'default' })
useSeoMeta({ title: '正在跳转到应用目录', robots: 'noindex' })

const route = useRoute()

await navigateTo({ path: '/apps', query: route.query, hash: route.hash }, { replace: true, redirectCode: 301 })
</script>

<template>
  <div class="sr-only">
    正在跳转到应用目录…
  </div>
</template>
