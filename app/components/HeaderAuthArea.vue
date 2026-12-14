<script setup lang="ts">
withDefaults(defineProps<{
  guestPresentation?: 'responsive' | 'labeled'
  guestLayout?: 'row' | 'grid'
}>(), {
  guestPresentation: 'responsive',
  guestLayout: 'row',
})

const user = useState<{ id?: string } | null>('auth_user', () => null)
const authReady = useState<boolean>('auth_ready', () => false)
const shouldMount = useState('header_auth_area_ready', () => false)
const isPreparing = shallowRef(false)
const router = useRouter()
const epoch = useState('auth_epoch', () => 0)
const isMounted = shallowRef(false)
const config = useRuntimeConfig()
const cookieSessionEnabled = config.public.cookieSession === true
const serverSession = cookieSessionEnabled ? useUserSession() : null

const restorationState = computed(() => resolveAuthRestorationState({
  cookieSessionEnabled,
  hasCurrentUser: Boolean(user.value?.id),
  serverSessionLoggedIn: Boolean(serverSession?.loggedIn.value),
  serverSessionReady: !cookieSessionEnabled || Boolean(serverSession?.ready.value),
}))
const serverSessionPending = computed(() => restorationState.value === 'pending')

function hasRestorableSession() {
  return restorationState.value === 'restorable'
}

async function prepareAuthArea() {
  if (!isMounted.value || shouldMount.value || isPreparing.value || serverSessionPending.value)
    return
  // Only the route guard or session plugin may resolve the protected shell.
  if (!user.value?.id && !isPublicAuthRoute(router.currentRoute.value.path))
    return

  // 先用持久化 cookie 会话是否存在这一轻量信号分流。匿名首页不加载完整认证模块，
  // cookie 会话存在时仍立即走完整的认证恢复。
  if (!hasRestorableSession()) {
    authReady.value = true
    return
  }

  const started = epoch.value
  const route = router.currentRoute.value
  const current = () => isMounted.value && epoch.value === started && router.currentRoute.value === route
  isPreparing.value = true
  try {
    const { useTcbAuthSession } = await import('~/composables/auth/useAuthSession')
    const { authReady, checkAuthStatus, isAuthenticated } = useTcbAuthSession()

    // 公开路由不经全局中间件，页头需要主动恢复持久化会话。
    // pending 期间始终保留完整认证区域骨架，只有确认访客后才展示登录 / 注册。
    if (!current())
      return
    if (!authReady.value || !isAuthenticated.value)
      await checkAuthStatus()

    if (!current() || !isAuthenticated.value)
      return

    const { useAccountAccess } = await import('~/composables/useAccountAccess')
    const { refresh } = useAccountAccess()
    const userId = user.value?.id
    if (!current() || !userId)
      return
    const resolvedAccess = await refresh(userId)
    if (!current() || !isAuthenticated.value || user.value?.id !== userId)
      return
    if (resolvedAccess.restricted) {
      // The session plugin owns protected prerendered pages such as /wallet.
      if (isPublicAuthRoute(route.path) && normalizeRoutePath(route.path) !== '/auth/callback')
        await navigateTo(authRedirect('/account-status', route), { replace: true })
      return
    }

    // 认证恢复与用户菜单代码加载都完成后再原子切换，避免通知图标先出现造成抖动。
    await preloadComponents(['UserMenu', 'NotificationBell'])
    if (current() && isAuthenticated.value && user.value?.id === userId)
      shouldMount.value = true
  }
  finally {
    isPreparing.value = false
    if (isMounted.value && !current() && user.value?.id)
      void prepareAuthArea()
  }
}

onMounted(() => {
  isMounted.value = true
  if (!user.value?.id)
    shouldMount.value = false
  void prepareAuthArea()
})

onBeforeUnmount(() => {
  isMounted.value = false
})

if (serverSession) {
  watch(
    [serverSession.ready, serverSession.loggedIn],
    () => void prepareAuthArea(),
  )
}

watch(
  () => user.value?.id,
  (id, previous) => {
    if (previous)
      shouldMount.value = false
    // 登录页与页头共用 auth_user；SPA 登录成功后立即切换完整认证区域。
    if (id)
      void prepareAuthArea()
  },
)
</script>

<template>
  <template v-if="shouldMount && user?.id">
    <LazyNotificationBell />

    <Suspense>
      <LazyUserMenu />

      <template #fallback>
        <UserMenuSkeleton />
      </template>
    </Suspense>
  </template>

  <HeaderAuthSkeleton v-else-if="!isMounted || isPreparing || serverSessionPending" />

  <AuthActionButtons v-else :presentation="guestPresentation" :layout="guestLayout" />
</template>
