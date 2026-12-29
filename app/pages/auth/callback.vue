<script setup lang="ts">
import YlfButton from '@yunlefun/vue/components/YlfButton.vue'
import YlfProgress from '@yunlefun/vue/components/YlfProgress.vue'
import { useAuthAcquisition } from '~/composables/auth/useAcquisition'
import { navigateAfterAuth } from '~/utils/authNavigation'
import { authLink, resolvePostAuthDestination } from '~/utils/authRoutes'
import { accountLabel } from '~/utils/displayName'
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
const callback = new AbortController()
const nuxtApp = useNuxtApp()
const sessionEpoch = nuxtApp._serverSessionEpoch
const current = () => !callback.signal.aborted && nuxtApp._serverSessionEpoch === sessionEpoch
const retryTarget = ref('/login')
const retryIsSignup = ref(false)
let retryTimer: ReturnType<typeof setTimeout> | null = null

function clearRetryTimer() {
  if (retryTimer !== null) {
    clearTimeout(retryTimer)
    retryTimer = null
  }
}

onBeforeUnmount(() => {
  callback.abort()
  clearRetryTimer()
})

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

  retryTimer = setTimeout(() => {
    status.value = 'success'
    message.value = '授权成功，请返回云乐坊 App'
  }, 1500)

  return true
}

function mapOidcProviderError(code: string): string {
  switch (code) {
    case 'access_denied':
      return '您已取消登录授权，请重新尝试'
    case 'login_required':
    case 'interaction_required':
      return '需要重新登录以完成授权'
    case 'temporarily_unavailable':
    case 'server_error':
      return '认证服务暂时不可用，请稍后重试'
    default:
      return '登录授权未完成，请重新尝试'
  }
}

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error)
    return err.message
  if (err && typeof err === 'object') {
    const e = err as Record<string, unknown>
    const msg = e.message || e.msg || e.error
    if (msg)
      return String(msg)
  }
  return ''
}

function friendlyAuthError(raw: string): string {
  if (/unauthenticated|credentials not found|登录态/i.test(raw))
    return '登录态校验失败，请重试'
  if (/invalid.*(?:code|grant)|code.*(?:used|expired)/i.test(raw))
    return '授权码已失效，请重新发起授权'
  if (raw === '回调参数缺失，请重新发起登录'
    || raw === '未能获取用户信息，请重试'
    || raw === '授权状态已过期或无效，请重新发起登录'
    || raw === '您已取消登录授权，请重新尝试'
    || raw === '需要重新登录以完成授权'
    || raw === '认证服务暂时不可用，请稍后重试'
    || raw === '登录授权未完成，请重新尝试'
    || raw === '重新验证的账号与当前登录账号不一致，请使用当前账号重试'
    || raw === '未能校验当前身份，请重试') {
    return raw
  }
  return '登录未完成，请重新尝试'
}

function rememberRedirect(redirect: string, screen?: 'login' | 'signup') {
  retryIsSignup.value = screen === 'signup'
  retryTarget.value = authLink(retryIsSignup.value ? '/signup' : '/login', redirect)
}

function navigateToRetry() {
  clearRetryTimer()
  if (current())
    void navigateAfterAuth(router, toast, retryTarget.value)
}

onMounted(async () => {
  if (handleNativeAppCallback())
    return

  const params = new URLSearchParams(window.location.search)
  const code = params.get('code')
  const state = params.get('state')
  const rawError = params.get('error')

  try {
    if (rawError || !code || !state) {
      const flow = state ? auth.consumeErrorFlow(state) : null
      if (flow) {
        if (flow.silent && rawError && isSilentAuthError(rawError)) {
          await navigateAfterAuth(router, toast, resolvePostAuthDestination(flow.redirect))
          return
        }
        rememberRedirect(flow.redirect, flow.screenHint)
      }
      throw new Error(rawError ? mapOidcProviderError(rawError) : '回调参数缺失，请重新发起登录')
    }

    const { redirect, silent, purpose } = await completeCallback({
      code,
      state,
      signal: callback.signal,
      onRedirect: rememberRedirect,
    })
    if (!current())
      return
    if (purpose === 'step_up') {
      status.value = 'success'
      message.value = '身份验证成功！正在返回...'
      toast.add({
        title: '身份验证通过',
        description: '请在确认窗口中完成后续操作',
        color: 'success',
      })
      await navigateAfterAuth(router, toast, resolvePostAuthDestination(redirect))
      return
    }

    await fetchUser()
    if (!current())
      return

    if (!isAuthenticated.value || !user.value)
      throw new Error('未能获取用户信息，请重试')

    const userId = user.value.id
    await recordAfterOAuthAuthentication('unknown', userId, state)
    if (!current() || !isAuthenticated.value || user.value?.id !== userId)
      return

    status.value = 'success'
    message.value = '登录成功！正在跳转...'

    if (!silent) {
      toast.add({
        title: '登录成功',
        description: `欢迎回来，${accountLabel(user.value)}！`,
        color: 'success',
      })
    }

    await navigateAfterAuth(router, toast, resolvePostAuthDestination(redirect))
  }
  catch (err: unknown) {
    if (!current())
      return
    const errMsg = friendlyAuthError(extractErrorMessage(err))
    status.value = 'error'
    message.value = errMsg

    toast.add({
      title: '登录失败',
      description: errMsg,
      color: 'error',
    })
    retryTimer = setTimeout(navigateToRetry, 3000)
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
    <div v-else-if="status === 'error'" class="space-y-3 pt-1">
      <p class="text-xs text-muted">
        {{ retryIsSignup ? '即将返回注册页面...' : '即将返回登录页面...' }}
      </p>
      <YlfButton
        data-testid="oidc-retry-button"
        type="button"
        variant="secondary"
        size="sm"
        @click="navigateToRetry"
      >
        {{ retryIsSignup ? '立即返回注册' : '立即返回登录' }}
      </YlfButton>
    </div>
  </div>
</template>
