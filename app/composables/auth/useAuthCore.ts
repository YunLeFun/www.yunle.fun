/**
 * 认证核心状态管理
 * 提供 user, loading, error 以及 fetchUser/checkAuthStatus/logout 等基础方法
 */
import type { User } from './types'
import { normalizeAvatarSource } from '~/utils/avatar'
import {
  generateTemporaryUsername,
  getUsernameUpdateErrorMessage,
  getUsernameValidationError,
  isTemporaryUsername,
  normalizeUsername,
} from '~/utils/username'
import { clearWalletCache } from '~/utils/wallet-cache'
import { fetchOidcUserInfo, isPlaceholderAuthEmail } from '~/utils/yunle-oidc'
import { getErrorMessage } from './types'
import { useAuthAcquisition } from './useAcquisition'
import { useServerSession } from './useServerSession'

export function useTcbAuthCore() {
  const auth = useYunleAuthClient()
  const { resumeAfterSessionRecovery } = useAuthAcquisition(auth)
  const nuxtApp = useNuxtApp()
  const config = useRuntimeConfig()
  const router = useRouter()
  const toast = useAppToast()
  const callRest = useYunleRest()
  const { getProfile, upsertMyProfile, syncRestricted } = useUserProfile()
  const { refresh: refreshAccountAccess, clear: clearAccountAccess } = useAccountAccess()
  const authOrigin = String(config.public.authOrigin || 'https://auth.yunle.fun').replace(/\/+$/, '')
  // cookie 会话编排（开关 cookieSession 开启时生效）
  const cookieSession = config.public.cookieSession as boolean
  const serverSession = (!import.meta.server && cookieSession)
    ? useUserSession()
    : null
  const { setServerSession, bootstrapFromCookie, clearServerSession } = useServerSession()

  async function hasServerCookieSession(): Promise<boolean> {
    if (import.meta.server || !serverSession)
      return false
    if (!serverSession.ready.value)
      await serverSession.fetch().catch(() => {})
    return Boolean(serverSession.loggedIn.value)
  }

  const user = useState<User | null>('auth_user', () => null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const isAuthenticated = computed(() => !!user.value)
  // 首次会话校验是否完成（跨组件共享）。用于区分「校验中」与「确实未登录」，
  // 让头像区在恢复登录态期间显示骨架占位，而非闪一下「登录 / 注册」按钮。
  const authReady = useState<boolean>('auth_ready', () => false)
  const authStatus = computed<'pending' | 'authenticated' | 'guest'>(() =>
    !authReady.value ? 'pending' : user.value ? 'authenticated' : 'guest',
  )
  // 认证代次（登出 / 清理时递增），用于阻止在途 fetchUser/setServerSession 晚归后复活已退出状态
  const authEpoch = useState<number>('auth_epoch', () => 0)
  // 新手机号用户首次登录时置位，由全局 OnboardingModal 接住弹一次引导（localStorage 按 uid 防重）
  const needsOnboarding = useState<boolean>('needs_onboarding', () => false)

  const clearAuth = () => {
    authEpoch.value += 1
    user.value = null
    error.value = null
    clearAccountAccess()
    clearWalletCache()
  }

  const fetchUser = async () => {
    const startEpoch = authEpoch.value
    try {
      loading.value = true
      error.value = null
      const { data: sessionData, error: sessionError } = await auth.getSession()
      if (authEpoch.value !== startEpoch)
        return null
      const accessToken = sessionData?.session?.access_token
      if (sessionError && !(sessionError.code === 'unauthenticated' && sessionError.message === 'credentials not found'))
        throw new Error(sessionError.message || '会话状态校验失败')
      if (!accessToken) {
        clearAuth()
        return null
      }

      const knownUserId = sessionData.session?.user?.id || ''
      const loadUserContext = (uid: string) => Promise.all([
        refreshAccountAccess(uid, true),
        getProfile({ userId: uid }, { throwOnError: true })
          .then(profile => ({ profile, failed: false }))
          .catch(() => ({ profile: null, failed: true })),
      ])
      const prefetchedContext = knownUserId ? loadUserContext(knownUserId) : null
      prefetchedContext?.catch(() => {})

      const info = await fetchOidcUserInfo({ authOrigin, accessToken })
      if (authEpoch.value !== startEpoch)
        return null

      auth.setSession({
        accessToken,
        expiresAt: sessionData.session?.expires_at,
        userId: info.sub,
      })

      if (cookieSession)
        await setServerSession().catch(() => false)

      if (authEpoch.value !== startEpoch)
        return null

      const oidcEmail = isPlaceholderAuthEmail(info.email) ? null : (info.email || null)
      const oidcPhone = info.phone_number || null
      const infoName = info.name?.trim() || ''

      // Seed provisional identity so useUserProfile sees user.value.id during upsertMyProfile.
      user.value = {
        id: info.sub,
        login: null,
        email: oidcEmail,
        phone: oidcPhone,
        nickname: (!looksLikePhone(infoName) ? infoName : '') || undefined,
        avatar: normalizeAvatarSource(info.picture || null, String(config.public.cloudbaseEnvId || '')),
        description: '',
        gender: '',
        role: 'USER',
        hasPassword: true,
        providers: [],
        identities: [],
        createdAt: '',
        updatedAt: '',
      }

      const [accountAccess, profileLookup] = (knownUserId === info.sub && prefetchedContext)
        ? await prefetchedContext
        : await loadUserContext(info.sub)
      if (authEpoch.value !== startEpoch)
        return null
      if (accountAccess.restricted)
        return user.value

      const existingProfile = profileLookup.profile
      const resolvedLogin = existingProfile?.login?.trim() || generateTemporaryUsername(info.sub)
      const hasProfileNickname = Boolean(existingProfile?.nickname?.trim())
      const resolvedNickname = existingProfile?.nickname?.trim()
        || (!looksLikePhone(infoName) ? infoName : '')
        || generateDefaultNickname(info.sub)
      if (!profileLookup.failed && !hasProfileNickname && (!infoName || looksLikePhone(infoName)))
        needsOnboarding.value = true

      const resolvedAvatar = normalizeAvatarSource(
        existingProfile?.avatar || info.picture || null,
        String(config.public.cloudbaseEnvId || ''),
      )
      const resolvedDescription = existingProfile?.description || ''

      user.value = {
        ...user.value,
        login: resolvedLogin,
        nickname: resolvedNickname,
        avatar: resolvedAvatar,
        description: resolvedDescription,
      }

      const needsProfileSync = !profileLookup.failed && (
        !existingProfile
        || !existingProfile.login
        || existingProfile.nickname !== resolvedNickname
        || existingProfile.avatar !== resolvedAvatar
      )
      if (needsProfileSync) {
        // Best-effort background sync so route recovery never waits on public-profile writes.
        void upsertMyProfile({
          login: resolvedLogin,
          nickname: resolvedNickname,
          avatar: resolvedAvatar,
          description: resolvedDescription,
        }).then((syncedProfile) => {
          if (authEpoch.value !== startEpoch)
            return
          if (!syncedProfile && !syncRestricted.value)
            console.warn('[auth] 公开资料同步未完成，将在下次登录重试')
        }).catch(() => {})
      }
      return user.value
    }
    catch (err: unknown) {
      if (authEpoch.value !== startEpoch)
        return null
      console.error('获取用户信息失败:', err)
      error.value = getErrorMessage(err)
      clearAuth()
      return null
    }
    finally {
      loading.value = false
      authReady.value = true
    }
  }

  const checkAuthStatus = async () => {
    // 折叠并发的重复校验：首屏中间件与 UserMenu 可能同时触发，复用同一次请求
    const inflight = nuxtApp._authCheckPromise as Promise<void> | undefined
    if (inflight)
      return inflight
    const run = (async () => {
      const startEpoch = authEpoch.value
      let navigatingSilent = false
      try {
        let { data } = await auth.getSession()
        if (authEpoch.value !== startEpoch)
          return
        if (cookieSession && !data?.session?.access_token && await hasServerCookieSession()) {
          if (authEpoch.value !== startEpoch)
            return
          const restoredFromCookie = await bootstrapFromCookie()
          if (authEpoch.value !== startEpoch)
            return
          if (restoredFromCookie) {
            data = (await auth.getSession()).data
            if (authEpoch.value !== startEpoch)
              return
          }
        }
        if (data?.session?.access_token) {
          await fetchUser()
          if (authEpoch.value === startEpoch && user.value?.id)
            void resumeAfterSessionRecovery(user.value.id)
        }
        else if (authEpoch.value === startEpoch) {
          clearAuth()
          const startedSilent = await auth.trySilentLogin?.()
          if (startedSilent)
            navigatingSilent = true
        }
      }
      catch {
        // 未登录
      }
      finally {
        if (!navigatingSilent)
          authReady.value = true
      }
    })()
    nuxtApp._authCheckPromise = run
    try {
      await run
    }
    finally {
      nuxtApp._authCheckPromise = null
    }
  }

  const logout = async () => {
    try {
      authEpoch.value += 1
      loading.value = true
      auth.clearSession()
      clearAuth()
      // 清 httpOnly cookie（若此时仍有封签请求在途，内部会等其落地后再清，防止旧 cookie 复活）
      if (cookieSession)
        await clearServerSession()
      toast.add({ title: '已退出登录', description: '期待您的再次光临', color: 'neutral' })
      auth.redirectToLogout('/login')
    }
    catch (err: unknown) {
      console.error('退出登录失败:', err)
      clearAuth()
      toast.add({ title: '退出失败', description: getErrorMessage(err), color: 'error' })
      await router.push('/login')
    }
    finally {
      loading.value = false
    }
  }

  const setUsername = async (username: string) => {
    const normalizedUsername = normalizeUsername(username)
    try {
      loading.value = true
      error.value = null
      const currentLogin = user.value?.login
      if (currentLogin && !isTemporaryUsername(currentLogin))
        throw new Error('用户名已设置，不可修改')
      const validationError = getUsernameValidationError(normalizedUsername)
      if (validationError)
        throw new Error(validationError)

      await callRest(
        '/v1/account/profiles/me',
        { method: 'PATCH', query: { restrictionResponse: 'v1' }, body: { login: normalizedUsername }, requiresAuth: true },
      )
      await fetchUser()
      toast.add({
        title: currentLogin ? '修改成功' : '设置成功',
        description: `您的用户名已设置为 @${normalizedUsername}`,
        color: 'success',
      })
    }
    catch (err: unknown) {
      console.error('设置用户名失败:', err)
      const message = getUsernameUpdateErrorMessage(err)
      error.value = message
      throw new Error(message)
    }
    finally {
      loading.value = false
    }
  }

  return {
    smsRegistrationEnabled: useSmsRegistrationEnabled(),
    auth,
    router,
    toast,
    user,
    loading,
    error,
    isAuthenticated,
    authReady,
    authStatus,
    needsOnboarding,
    startLogin: auth.startLogin,
    completeCallback: auth.completeCallback,
    clearAuth,
    fetchUser,
    checkAuthStatus,
    logout,
    setUsername,
  }
}
