<script setup lang="ts">
import { ArrowRightIcon, ShieldCheckIcon } from '@lucide/vue'
import { Button } from '@/components/ui/button'

const props = defineProps<{ screen: 'login' | 'signup' }>()
const { entry, alternateLink, loading, redirecting, start } = useAuthPage(props.screen)
const signup = computed(() => props.screen === 'signup')
const authOrigin = useRuntimeConfig().public.authOrigin || 'https://auth.yunle.fun'
const authHost = computed(() => {
  try {
    return new URL(authOrigin).host || 'YunLeFun ID'
  }
  catch {
    return 'YunLeFun ID'
  }
})

const heading = computed(() => {
  if (signup.value)
    return '创建 YunLeFun ID'
  return entry.value.kind === 'device' ? '登录以授权桌面应用' : '登录云乐坊'
})

const submitLabel = computed(() => {
  if (redirecting.value)
    return '正在前往 YunLeFun ID…'
  if (signup.value)
    return '前往 YunLeFun ID 注册 / 登录'
  return entry.value.kind === 'direct' ? '前往 YunLeFun ID 登录' : '前往 YunLeFun ID 登录并继续'
})
</script>

<template>
  <AuthPassFrame data-testid="oidc-login-entry" :class="signup ? 'ylf-auth-signup' : 'ylf-auth-login'">
    <h1 class="ylf-title text-balance [overflow-wrap:anywhere]">
      {{ heading }}
    </h1>
    <p v-if="signup" class="mt-2 leading-6 text-muted">
      用邮箱或手机号接收验证码，<br>注册后可设置密码或通行密钥。
    </p>
    <p v-else-if="entry.kind !== 'device'" class="mt-2 leading-6 text-muted">
      使用 YunLeFun ID 登录，<br>支持密码、通行密钥或验证码。
    </p>
    <AuthEntryBanner v-if="entry.kind !== 'direct'" class="mt-3" />

    <Button
      :data-testid="signup ? 'oidc-signup-button' : 'oidc-login-button'"
      type="button"
      size="lg"
      class="auth-pass__action mt-6 h-auto min-h-11 w-full px-2 py-2 text-[0.9375rem] font-semibold text-balance whitespace-normal disabled:opacity-80 max-[359px]:text-sm sm:min-h-12"
      aria-describedby="auth-destination"
      :disabled="redirecting || loading"
      :aria-busy="redirecting || undefined"
      @click="start"
    >
      <span aria-live="polite">{{ submitLabel }}</span>
      <ArrowRightIcon aria-hidden="true" />
    </Button>
    <p id="auth-destination" class="auth-pass__notice mt-3.5 flex items-start gap-1.5 text-xs leading-5 text-muted sm:text-[0.8125rem]">
      <ShieldCheckIcon class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span class="[overflow-wrap:anywhere]">
        将在 <bdi>{{ authHost }}</bdi> <span class="inline-block">{{ signup ? '完成验证并创建账号。' : '完成验证，随后自动返回。' }}</span>
      </span>
    </p>

    <template #alternate>
      <span>{{ signup ? '已有云乐坊账号？' : '还没有账号？' }}</span>
      <NuxtLink :to="alternateLink" class="inline-flex min-h-11 items-center font-medium text-primary hover:underline">
        {{ signup ? '立即登录' : '创建 YunLeFun ID' }}
      </NuxtLink>
    </template>
  </AuthPassFrame>
</template>
