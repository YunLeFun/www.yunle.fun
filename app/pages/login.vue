<script setup lang="ts">
import { Button } from '@/components/ui/button'
import { withAuthRedirect } from '~/utils/auth-entry'
import { navigateAfterAuth } from '~/utils/authNavigation'
import { getSafeLoginRedirect } from '~/utils/authRoutes'

definePageMeta({
  layout: 'auth',
})

useSeoMeta({
  title: '登录 / 注册',
  description: '登录或创建您的云乐坊账号',
})

const { startLogin, loading } = useTcbAuth()
const user = useState<{ id?: string } | null>('auth_user', () => null)
const router = useRouter()
const toast = useAppToast()
const { entry, ssoClient } = useAuthEntry()
const redirectTarget = computed(() => getSafeLoginRedirect(router.currentRoute.value.query.redirect))
const signupLink = computed(() => withAuthRedirect('/signup', entry.value))

const heading = computed(() => {
  if (entry.value.kind === 'sso' && ssoClient.value)
    return { prefix: '登录', highlight: ssoClient.value.name, subtitle: '使用你的云乐坊账号继续' }
  if (entry.value.kind === 'sso')
    return { prefix: '使用', highlight: '云乐坊账号', subtitle: '登录后将返回发起请求的应用' }
  if (entry.value.kind === 'device')
    return { prefix: '登录以授权', highlight: '桌面应用', subtitle: '登录后在下一步核对设备并授权' }
  return { prefix: '登录', highlight: '云乐坊', subtitle: '统一使用 YunLeFun ID 登录，支持手机号验证码、密码与第三方账号' }
})
const submitLabel = computed(() => entry.value.kind === 'direct' ? '前往 YunLeFun ID 登录' : '前往 YunLeFun ID 登录并继续')

const redirecting = shallowRef(false)

onMounted(() => {
  if (user.value?.id) {
    void navigateAfterAuth(router, toast, redirectTarget.value, 'replace')
  }
})

async function handleStartLogin() {
  if (redirecting.value || loading.value)
    return
  redirecting.value = true
  try {
    await startLogin({ redirect: redirectTarget.value })
  }
  catch (err: unknown) {
    redirecting.value = false
    toast.add({
      title: '无法跳转登录页',
      description: err instanceof Error ? err.message : '请稍后重试',
      color: 'error',
    })
  }
}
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
        @click="handleStartLogin"
      >
        <Icon name="i-lucide-shield-check" class="size-4" aria-hidden="true" />
        {{ redirecting ? '正在前往 YunLeFun ID...' : submitLabel }}
      </Button>

      <p class="text-xs leading-5 text-muted">
        将安全跳转至 <span class="font-mono">auth.yunle.fun</span> 完成身份验证后自动返回当前页面。
      </p>
    </div>

    <div class="flex items-center justify-between border-t border-default pt-4 text-sm text-muted">
      <span>还没有账号？</span>
      <NuxtLink :to="signupLink" class="font-medium text-primary hover:underline">
        创建 YunLeFun ID
      </NuxtLink>
    </div>
  </div>
</template>
