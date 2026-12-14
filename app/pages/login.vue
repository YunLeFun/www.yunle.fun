<script setup lang="ts">
import { Button } from '@/components/ui/button'

definePageMeta({
  layout: 'auth',
})

useSeoMeta({
  title: '登录 / 注册',
  description: '登录或创建您的云乐坊账号',
})

const { entry, alternateLink, loading, redirecting, start } = useAuthPage('login')

const heading = computed(() => {
  if (entry.value.kind === 'device')
    return { prefix: '登录以授权', highlight: '桌面应用', subtitle: '登录后在下一步核对设备并授权' }
  return { prefix: '登录', highlight: '云乐坊', subtitle: '统一使用 YunLeFun ID 登录，支持账号密码与通行密钥快捷登录，也可切换验证码登录' }
})
const submitLabel = computed(() => entry.value.kind === 'direct' ? '前往 YunLeFun ID 登录' : '前往 YunLeFun ID 登录并继续')
</script>

<template>
  <div data-testid="oidc-login-entry" class="ylf-auth-login w-full space-y-6">
    <div class="space-y-2">
      <h1 class="ylf-title [overflow-wrap:anywhere]">
        {{ heading.prefix }} {{ heading.highlight }}
      </h1>
      <p class="text-sm leading-6 text-muted">
        {{ heading.subtitle }}
      </p>
      <AuthEntryBanner v-if="entry.kind !== 'direct'" />
    </div>

    <div class="space-y-4">
      <Button
        data-testid="oidc-login-button"
        type="button"
        size="lg"
        class="min-h-11 w-full"
        :disabled="redirecting || loading"
        @click="start"
      >
        <Icon name="i-lucide-shield-check" class="size-4" aria-hidden="true" />
        {{ redirecting ? '正在前往 YunLeFun ID...' : submitLabel }}
      </Button>

      <p class="text-xs leading-5 text-muted">
        将安全跳转至 <span class="font-mono">auth.yunle.fun</span> 完成身份验证后自动返回当前页面。
      </p>
    </div>

    <div class="flex items-center justify-between border-t border-border/60 pt-4 text-sm text-muted">
      <span>还没有账号？</span>
      <NuxtLink :to="alternateLink" class="font-medium text-primary hover:underline">
        创建 YunLeFun ID
      </NuxtLink>
    </div>
  </div>
</template>
