<script setup lang="ts">
definePageMeta({
  layout: 'auth',
})

useSeoMeta({
  title: '登录 / 注册',
  description: '登录或创建您的云乐坊账号',
})
</script>

<template>
  <AuthBoardingPass screen="login" />
</template>
