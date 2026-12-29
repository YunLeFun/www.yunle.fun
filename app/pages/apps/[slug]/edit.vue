<script setup lang="ts">
import { getMyAppEditPath, MY_APPS_PATH } from '~/utils/appRoutes'

definePageMeta({ layout: 'default' })
useSeoMeta({ title: '正在跳转到应用管理', robots: 'noindex' })

const route = useRoute()
const slug = String(route.params.slug || '').trim()
const target = slug ? getMyAppEditPath(slug) : MY_APPS_PATH

await navigateTo({ path: target, query: route.query, hash: route.hash }, { replace: true, redirectCode: 302 })
</script>

<template>
  <div class="sr-only">
    正在跳转到应用管理页面…
  </div>
</template>
