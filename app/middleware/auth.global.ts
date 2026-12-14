/**
 * 全局认证中间件
 * 在每次路由切换时检查认证状态
 */
import { captureAcquisitionTouch } from '~/utils/acquisition'
import { captureBrowserAcquisition } from '~/utils/acquisition-storage'

// A guard redirect starts a new navigation, even if the original navigation
// was superseded while it waited for the account service.
const latestNavigation = new WeakMap<object, symbol>()

export default defineNuxtRouteMiddleware(async (to) => {
  // 仅在客户端运行
  if (import.meta.server)
    return

  const nuxtApp = useNuxtApp()
  const navigation = Symbol('auth_navigation')
  latestNavigation.set(nuxtApp, navigation)
  const current = () => latestNavigation.get(nuxtApp) === navigation
  const normalizedPath = normalizeRoutePath(to.path)
  // The callback must consume its own state before restoring an older session.
  if (normalizedPath === '/auth/callback')
    return

  const hasUtmQuery = ['utm_source', 'utm_medium', 'utm_campaign'].some(key => to.query[key])
  const touch = hasUtmQuery
    ? captureAcquisitionTouch(new URL(to.fullPath, window.location.origin), '')
    : null
  if (['/login', '/signup'].includes(normalizedPath) || touch?.utmSource || touch?.utmMedium || touch?.utmCampaign)
    captureBrowserAcquisition(to.fullPath)

  const config = useRuntimeConfig()
  const currentUser = useState<{ id?: string } | null>('auth_user', () => null)
  const cookieSessionEnabled = config.public.cookieSession === true
  const serverSession = cookieSessionEnabled ? useUserSession() : null
  const restorationState = () => resolveAuthRestorationState({
    cookieSessionEnabled,
    hasCurrentUser: Boolean(currentUser.value?.id),
    serverSessionLoggedIn: Boolean(serverSession?.loggedIn.value),
    serverSessionReady: !cookieSessionEnabled || Boolean(serverSession?.ready.value),
  })

  const isSsrPrerenderedHydration = Boolean(nuxtApp.payload.serverRendered)
    && Boolean(nuxtApp.payload.prerenderedAt)
    && nuxtApp.isHydrating

  // SSR shells recover after mount (header or session.client). Client-only
  // shells are also hydrating, but must run the guard on their first visit.
  if (isSsrPrerenderedHydration)
    return
  if (restorationState() === 'pending')
    await serverSession?.fetch()
  if (!current())
    return

  const hasRestorableSession = restorationState() === 'restorable'

  // 公开页面无需为明确的匿名访客初始化 OIDC 会话。已有 cookie 会话时仍恢复
  // 完整认证态并执行账号限制检查；受保护页面则始终走原有认证门禁。
  if (!shouldRestoreAuthOnRoute(to.path, hasRestorableSession)) {
    useState<boolean>('auth_ready', () => false).value = true
    return
  }

  const { useTcbAuthSession } = await import('~/composables/auth/useAuthSession')
  if (!current())
    return
  const { checkAuthStatus, isAuthenticated, authReady, user } = useTcbAuthSession()

  // 首次访问或访客路由切入后存在可恢复会话时恢复登录态；authReady 且无待恢复会话时
  // 信任内存登录态，不再每次导航重复 getSession（checkAuthStatus 内部亦会折叠并发调用）
  if (!authReady.value || (!isAuthenticated.value && hasRestorableSession))
    await checkAuthStatus()
  if (!current())
    return

  if (isAuthenticated.value) {
    const { useAccountAccess } = await import('~/composables/useAccountAccess')
    if (!current())
      return
    const { refresh } = useAccountAccess()
    const epoch = useState('auth_epoch', () => 0)
    const started = epoch.value
    const userId = user.value?.id
    if (userId) {
      const status = await refresh(userId, normalizedPath === '/account-status')
      if (!current())
        return
      if (isAuthenticated.value && user.value?.id === userId && epoch.value === started) {
        if (status.restricted && normalizedPath !== '/account-status')
          return navigateTo(authRedirect('/account-status', to))
        if (!status.restricted && normalizedPath === '/account-status')
          return navigateTo(authLocation(authReturnTarget(to)))
        return
      }
      // A different signed-in account must pass its own check.
      if (isAuthenticated.value && user.value?.id)
        return navigateTo(authRedirect('/account-status', to))
    }
  }

  if (!isPublicAuthRoute(normalizedPath))
    return navigateTo(authRedirect('/login', to))
})
