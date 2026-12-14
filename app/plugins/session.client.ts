export default defineNuxtPlugin(async (nuxtApp) => {
  // Retire the path-only handoff used by older tabs. Never read it back.
  try {
    window.sessionStorage.removeItem('ylf_account_status_return_hash')
  }
  catch {
    // Private browsing can disable storage.
  }
  const pathname = normalizeRoutePath(window.location.pathname)
  const epoch = useState('auth_epoch', () => 0)
  const started = epoch.value
  const cookieSessionEnabled = useRuntimeConfig().public.cookieSession === true
  const isProtectedBootstrapRoute = Boolean(pathname) && !isPublicAuthRoute(pathname)

  if (!nuxtApp.payload.serverRendered) {
    if (cookieSessionEnabled && isProtectedBootstrapRoute) {
      const { useServerSession } = await import('~/composables/auth/useServerSession')
      await useServerSession().bootstrapFromCookie()
    }
    else {
      await useUserSession().fetch()
    }
  }
  else if (nuxtApp.payload.prerenderedAt && (isProtectedBootstrapRoute || pathname === '/login')) {
    // 预渲染受保护页（如 /wallet）：不阻塞水合，同时消费内联 <head> 启动的 bootstrap 请求，
    // 并在挂载后并发预取钱包数据与恢复完整会话。
    const bootstrapPromise = cookieSessionEnabled
      ? import('~/composables/auth/useServerSession').then(m => m.useServerSession().bootstrapFromCookie())
      : Promise.resolve(false)

    // app:mounted can precede hydration of an async page inside Suspense.
    nuxtApp.hooks.hookOnce('app:suspense:resolve', async () => {
      // During deferred hydration Nuxt temporarily exposes the bare payload
      // route. The browser still holds the complete, original return URL.
      const { location } = window
      const router = useRouter()
      const route = router.resolve(location.pathname + location.search + location.hash)
      const locationKey = () => normalizedRouterPath(location.pathname + location.search) + location.hash
      const original = locationKey()
      const stillHere = () => epoch.value === started && locationKey() === original
        && normalizeRoutePath(route.path) === pathname
      const restored = await bootstrapPromise
      if (!stillHere())
        return
      if (restored) {
        if (pathname === '/wallet') {
          const asset = new URLSearchParams(window.location.search).get('asset') === 'ai-points'
            ? 'ai-points'
            : 'coin'
          if (asset === 'coin')
            void import('~/composables/useWalletData').then(m => stillHere() ? m.prefetchWalletOnSession(asset) : undefined)
        }

        const [{ useTcbAuthSession }, { useAccountAccess }] = await Promise.all([
          import('~/composables/auth/useAuthSession'),
          import('~/composables/useAccountAccess'),
        ])
        const { checkAuthStatus, isAuthenticated, user } = useTcbAuthSession()
        if (!stillHere())
          return
        await checkAuthStatus()
        if (isAuthenticated.value && user.value?.id) {
          if (!stillHere())
            return
          const userId = user.value.id
          const { refresh } = useAccountAccess()
          const resolvedAccess = await refresh(userId)
          if (!stillHere() || !isAuthenticated.value || user.value?.id !== userId)
            return
          // Nuxt may still be running middleware for the deferred URL. In that
          // window navigateTo returns a guard result instead of navigating.
          if (resolvedAccess.restricted)
            await router.replace(authRedirect('/account-status', route))
          else if (pathname === '/login')
            await router.replace(authLocation(authReturnTarget(route)))
          return
        }
      }

      useState<boolean>('auth_ready', () => false).value = true
      const currentUser = useState<{ id?: string } | null>('auth_user', () => null)
      if (!currentUser.value?.id && locationKey() === original && !isPublicAuthRoute(route.path))
        await router.replace(authRedirect('/login', route))
    })
  }
  else if (Boolean(nuxtApp.payload.prerenderedAt) || Boolean(nuxtApp.payload.isCached)) {
    nuxtApp.hook('app:suspense:resolve', async () => {
      await useUserSession().fetch()
    })
  }

  try {
    if (localStorage.getItem('temp-nuxt-auth-utils-popup')) {
      localStorage.removeItem('temp-nuxt-auth-utils-popup')
      const error = useError()
      if (!error.value)
        window.close()
    }
  }
  catch (error) {
    console.error('[nuxt-auth-utils] Could not use localStorage during popup flow last step. Popup won\'t be closed automatically.', error)
  }
})
