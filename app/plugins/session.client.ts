import { isPublicAuthRoute } from '~/utils/authRoutes'

export default defineNuxtPlugin(async (nuxtApp) => {
  const pathname = typeof window !== 'undefined' ? window.location.pathname : ''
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
  else if (Boolean(nuxtApp.payload.prerenderedAt) && isProtectedBootstrapRoute) {
    // 预渲染受保护页（如 /wallet）：不阻塞水合，同时消费内联 <head> 启动的 bootstrap 请求，
    // 并在挂载后并发预取钱包数据与恢复完整会话。
    const bootstrapPromise = cookieSessionEnabled
      ? import('~/composables/auth/useServerSession').then(m => m.useServerSession().bootstrapFromCookie())
      : Promise.resolve(false)

    nuxtApp.hook('app:mounted', async () => {
      const restored = await bootstrapPromise
      if (restored) {
        if (pathname === '/wallet' || pathname === '/wallet/') {
          const asset = new URLSearchParams(window.location.search).get('asset') === 'ai-points'
            ? 'ai-points'
            : 'coin'
          if (asset === 'coin')
            void import('~/composables/useWalletData').then(m => m.prefetchWalletOnSession(asset))
        }

        const [{ useTcbAuthSession }, { useAccountAccess }] = await Promise.all([
          import('~/composables/auth/useAuthSession'),
          import('~/composables/useAccountAccess'),
        ])
        const { checkAuthStatus, isAuthenticated, user } = useTcbAuthSession()
        await checkAuthStatus()
        if (isAuthenticated.value) {
          const { access, refresh } = useAccountAccess()
          await refresh(user.value?.id)
          const route = useRoute()
          if (access.value.restricted && route.path !== '/account-status')
            await navigateTo(buildAccountStatusLocation(route.fullPath))
          return
        }
      }

      useState<boolean>('auth_ready', () => false).value = true
      const route = useRoute()
      const currentUser = useState<{ id?: string } | null>('auth_user', () => null)
      if (!currentUser.value?.id && !isPublicAuthRoute(route.path)) {
        await navigateTo({
          path: '/login',
          query: { redirect: route.fullPath },
        }, { replace: true })
      }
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
