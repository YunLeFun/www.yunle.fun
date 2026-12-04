<script setup lang="ts">
import { Button } from '@/components/ui/button'
import { withAuthRedirect } from '~/utils/auth-entry'
import { navigateAfterAuth } from '~/utils/authNavigation'
import { getSafeLoginRedirect } from '~/utils/authRoutes'

definePageMeta({
  layout: 'auth',
})

useSeoMeta({
  title: '注册',
  description: '注册云乐坊账号，开始您的旅程',
})

const { startLogin, loading, isAuthenticated } = useTcbAuth()
const router = useRouter()
const toast = useAppToast()
const { entry, ssoClient } = useAuthEntry()
const redirectTarget = computed(() => getSafeLoginRedirect(router.currentRoute.value.query.redirect))
const loginLink = computed(() => withAuthRedirect('/login', entry.value))
const appName = computed(() => ssoClient.value?.name ?? null)
const redirecting = shallowRef(false)

onMounted(() => {
  if (isAuthenticated.value) {
    void navigateAfterAuth(router, toast, redirectTarget.value, 'replace')
  }
})

async function handleStartSignup() {
  if (redirecting.value || loading.value)
    return
  redirecting.value = true
  try {
    await startLogin({ redirect: redirectTarget.value, screenHint: 'signup' })
  }
  catch (err: unknown) {
    redirecting.value = false
    toast.add({
      title: '无法跳转注册页',
      description: err instanceof Error ? err.message : '请稍后重试',
      color: 'error',
    })
  }
}
</script>

<template>
  <div data-testid="oidc-login-entry" class="ylf-auth-signup w-full space-y-6">
    <div class="space-y-2">
      <h1 class="ylf-title [overflow-wrap:anywhere]">
        {{ appName ? `注册以登录 ${appName}` : '创建 YunLeFun ID' }}
      </h1>
      <p class="text-sm leading-6 text-muted">
        使用手机号验证码一键注册并登录云乐坊全站服务。
      </p>
      <AuthEntryBanner v-if="entry.kind !== 'direct'" />
    </div>

    <div class="space-y-4">
      <Button
        data-testid="oidc-signup-button"
        type="button"
        size="lg"
        class="min-h-11 w-full"
        :disabled="redirecting || loading"
        @click="handleStartSignup"
      >
        <Icon name="i-lucide-user-plus" class="size-4" aria-hidden="true" />
        {{ redirecting ? '正在前往 YunLeFun ID...' : '前往 YunLeFun ID 注册 / 登录' }}
      </Button>

      <p class="text-xs leading-5 text-muted">
        将跳转至 <span class="font-mono">auth.yunle.fun</span> 完成手机号验证与账号创建。
      </p>
    </div>

    <div class="flex items-center justify-between border-t border-default pt-4 text-sm text-muted">
      <span>已有云乐坊账号？</span>
      <NuxtLink :to="loginLink" class="font-medium text-primary hover:underline">
        立即登录
      </NuxtLink>
    </div>
  </div>
</template>
