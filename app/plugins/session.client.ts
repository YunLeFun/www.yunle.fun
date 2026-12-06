import { isPublicAuthRoute } from '~/utils/authRoutes'

export default defineNuxtPlugin(async (nuxtApp) => {
  if (!nuxtApp.payload.serverRendered) {
    const pathname = typeof window !== 'undefined' ? window.location.pathname : ''
    const cookieSessionEnabled = useRuntimeConfig().public.cookieSession === true
    if (cookieSessionEnabled && pathname && pathname !== '/auth/cook-account' && !isPublicAuthRoute(pathname)) {
      const { useServerSession } = await import('~/composables/auth/useServerSession')
      await useServerSession().bootstrapFromCookie()
    }
    else {
      await useUserSession().fetch()
    }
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
