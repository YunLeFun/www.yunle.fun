/**
 * 全局认证中间件
 * 在每次路由切换时检查认证状态
 */
import { captureAcquisitionTouch } from '~/utils/acquisition'
import { captureBrowserAcquisition } from '~/utils/acquisition-storage'

export default defineNuxtRouteMiddleware(async (to) => {
  // 仅在客户端运行
  // Compare the existing browser account before any recovery can update its session cookie.
  if (import.meta.server || to.path === '/auth/cook-account')
    return

  const hasUtmQuery = ['utm_source', 'utm_medium', 'utm_campaign'].some(key => to.query[key])
  const touch = hasUtmQuery && !to.path.startsWith('/auth/callback')
    ? captureAcquisitionTouch(new URL(to.fullPath, window.location.origin), '')
    : null
  if (to.path === '/auth/sso' || to.path === '/auth/app' || ['/login', '/signup'].includes(to.path) || touch?.utmSource || touch?.utmMedium || touch?.utmCampaign)
    captureBrowserAcquisition(to.fullPath)

  const config = useRuntimeConfig()
  const nuxtApp = useNuxtApp()
  const currentUser = useState<{ id?: string } | null>('auth_user', () => null)
  const cookieSessionEnabled = config.public.cookieSession === true
  const serverSession = cookieSessionEnabled ? useUserSession() : null
  const restorationState = () => resolveAuthRestorationState({
    cookieSessionEnabled,
    hasCurrentUser: Boolean(currentUser.value?.id),
    hasPersistedCredentials: false,
    serverSessionLoggedIn: Boolean(serverSession?.loggedIn.value),
    serverSessionReady: !cookieSessionEnabled || Boolean(serverSession?.ready.value),
  })

  if (restorationState() === 'pending') {
    // 预渲染公开页由 nuxt-auth-utils 在 app:suspense:resolve 后统一拉取一次 /api/_auth/session，
    // 再由 HeaderAuthArea 接管会话恢复；预渲染受保护页（如 /wallet）首次水合由 session.client 异步恢复，
    // 均不阻断首屏水合。
    if (Boolean(nuxtApp.payload.prerenderedAt) && (isPublicAuthRoute(to.path) || nuxtApp.isHydrating))
      return
    await serverSession?.fetch()
  }

  if (Boolean(nuxtApp.payload.prerenderedAt) && nuxtApp.isHydrating && !isPublicAuthRoute(to.path))
    return

  const hasRestorableSession = restorationState() === 'restorable'

  // 公开页面无需为明确的匿名访客初始化 CloudBase。已有本地 / cookie 会话时仍恢复
  // 完整认证态并执行账号限制检查；受保护页面则始终走原有认证门禁。
  if (!shouldRestoreAuthOnRoute(to.path, hasRestorableSession)) {
    useState<boolean>('auth_ready', () => false).value = true
    return
  }

  const { useTcbAuthSession } = await import('~/composables/auth/useAuthSession')
  const { checkAuthStatus, isAuthenticated, authReady } = useTcbAuthSession()

  // 首次访问或访客路由切入后存在可恢复会话时恢复登录态；authReady 且无待恢复会话时
  // 信任内存登录态，不再每次导航重复 getSession（checkAuthStatus 内部亦会折叠并发调用）
  if (!authReady.value || (!isAuthenticated.value && hasRestorableSession))
    await checkAuthStatus()

  if (isAuthenticated.value) {
    const { useAccountAccess } = await import('~/composables/useAccountAccess')
    const { access, refresh } = useAccountAccess()
    const { user } = useTcbAuthSession()
    // 状态页必须绕过短缓存，避免用户刚提交注销后仍被旧 active 状态送回首页。
    await refresh(user.value?.id, to.path === '/account-status')
    if (access.value.restricted && to.path !== '/account-status')
      return navigateTo('/account-status')
    if (!access.value.restricted && to.path === '/account-status')
      return navigateTo('/')
  }

  if (isPublicAuthRoute(to.path))
    return

  if (!isAuthenticated.value) {
    return navigateTo({
      path: '/login',
      query: { redirect: to.fullPath },
    })
  }
})
