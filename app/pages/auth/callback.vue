<script setup lang="ts">
import YlfProgress from '@yunlefun/vue/components/YlfProgress.vue'
import { useAuthAcquisition } from '~/composables/auth/useAcquisition'
import { navigateAfterAuth } from '~/utils/authNavigation'
import { isSilentAuthError } from '~/utils/yunle-oidc'

/**
 * 通用 OIDC / 原生 App 回调页面
 *
 * 处理两种场景：
 * 1. Web OIDC PKCE 登录回调（auth.yunle.fun）— 交换 code 换取令牌并同步用户信息后跳转目标页
 * 2. 原生 App 回调（state 以 'app-' 开头）— 通过 deeplink 把 code+state 传回 App
 */

/** 与 apps.yunle.fun 中 NATIVE_OAUTH_STATE_PREFIX 保持一致 */
const NATIVE_OAUTH_STATE_PREFIX = 'app-'

definePageMeta({
  layout: 'auth',
})

const router = useRouter()
const auth = useYunleAuthClient()
const { completeCallback, fetchUser, isAuthenticated, user } = useTcbAuth()
const { recordAfterOAuthAuthentication } = useAuthAcquisition(auth)
const toast = useAppToast()

const status = ref<'checking' | 'success' | 'error'>('checking')
const message = ref('正在验证身份...')
const isNativeApp = ref(false)

/**
 * 检测是否来自原生 App (apps.yunle.fun) 的 OAuth 回调
 * 如果是，通过 deeplink 把 code+state 传回 App
 */
function handleNativeAppCallback(): boolean {
  const params = new URLSearchParams(window.location.search)
  const code = params.get('code')
  const state = params.get('state')

  if (!state?.startsWith(NATIVE_OAUTH_STATE_PREFIX) || !code)
    return false

  isNativeApp.value = true
  message.value = '正在返回云乐坊 App...'

  const deeplink = `yunlefun://auth/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`
  window.location.href = deeplink

  setTimeout(() => {
    status.value = 'success'
    message.value = '授权成功，请返回云乐坊 App'
  }, 1500)

  return true
}

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error)
    return err.message
  if (err && typeof err === 'object') {
    const e = err as Record<string, unknown>
    const msg = e.error_description || e.message || e.msg || e.error
    if (msg)
      return String(msg)
  }
  return String(err)
}

function friendlyAuthError(raw: string): string {
  if (/unauthenticated|credentials not found|登录态/i.test(raw))
    return '登录态校验失败，请重试'
  if (/invalid.*(?:code|grant)|code.*(?:used|expired)/i.test(raw))
    return '授权码已失效，请重新发起授权'
  return raw
}

onMounted(async () => {
  if (handleNativeAppCallback())
    return

  const params = new URLSearchParams(window.location.search)
  const code = params.get('code')
  const state = params.get('state')
  const rawError = params.get('error')
  const providerError = params.get('error_description') || rawError

  try {
    if (rawError && state && isSilentAuthError(rawError)) {
      const silentRedirect = auth.consumeSilentError?.(state)
      if (silentRedirect !== null && silentRedirect !== undefined) {
        await router.replace(silentRedirect)
        return
      }
    }
    if (providerError)
      throw new Error(`授权未完成：${providerError}`)
    if (!code || !state)
      throw new Error('回调参数缺失，请重新发起登录')

    const { redirect, silent } = await completeCallback({ code, state })
    await fetchUser()

    if (!isAuthenticated.value || !user.value)
      throw new Error('未能获取用户信息，请重试')

    await recordAfterOAuthAuthentication('unknown', user.value.id, state)

    status.value = 'success'
    message.value = '登录成功！正在跳转...'

    if (!silent) {
      toast.add({
        title: '登录成功',
        description: `欢迎回来，${user.value.nickname || user.value.login}！`,
        color: 'success',
      })
    }

    await navigateAfterAuth(router, toast, redirect)
  }
  catch (err: unknown) {
    const errMsg = friendlyAuthError(extractErrorMessage(err))
    console.error('OIDC 回调处理失败:', err)
    status.value = 'error'
    message.value = errMsg || '操作失败，请重试'

    toast.add({
      title: '登录失败',
      description: errMsg || '请重新尝试',
      color: 'error',
    })
    setTimeout(() => {
      router.push('/login')
    }, 3000)
  }
})
</script>

<template>
  <div class="text-center space-y-4" role="status" aria-live="polite">
    <div v-if="status !== 'checking'" class="flex justify-center">
      <Icon
        v-if="status === 'success'"
        name="i-lucide-check-circle"
        class="size-6 text-[var(--ylf-status-success-text)]"
        aria-hidden="true"
      />
      <Icon
        v-else
        name="i-lucide-x-circle"
        class="size-6 text-error"
        aria-hidden="true"
      />
    </div>
    <h1 class="ylf-title">
      {{ isNativeApp ? '正在返回 App' : status === 'checking' ? '正在登录' : status === 'success' ? '登录成功' : '登录失败' }}
    </h1>
    <p class="text-sm leading-6 text-muted">
      {{ message }}
    </p>
    <div v-if="status === 'checking'" class="pt-1">
      <YlfProgress label="正在验证授权" />
    </div>
    <p v-else-if="status === 'error'" class="text-xs text-muted">
      即将返回登录页面...
    </p>
  </div>
</template>
