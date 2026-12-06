import { readPendingAcquisition } from '~/utils/acquisition-pending'
import { captureBrowserAcquisition } from '~/utils/acquisition-storage'

export default defineNuxtPlugin({
  name: 'acquisition',
  enforce: 'pre',
  setup(nuxtApp) {
    const pathname = window.location.pathname
    const needsImmediateCapture = Boolean(
      window.location.search
      || document.referrer
      || pathname.startsWith('/auth/')
      || pathname === '/login'
      || pathname === '/signup',
    )
    if (needsImmediateCapture)
      captureBrowserAcquisition()
    const ready = useState<boolean>('auth_ready', () => false)
    const user = useState<{ id: string } | null>('auth_user', () => null)
    const resume = async (trigger: 'session_recovery' | 'online') => {
      if (!readPendingAcquisition())
        return
      const userId = ready.value ? user.value?.id : undefined
      if (!userId)
        return
      const [{ useYunleAuthClient }, { useAuthAcquisition }] = await Promise.all([
        import('~/composables/useYunleAuthClient'),
        import('~/composables/auth/useAcquisition'),
      ])
      const auth = await nuxtApp.runWithContext(() => useYunleAuthClient())
      await useAuthAcquisition(auth).resumeAfterSessionRecovery(userId, trigger)
    }
    nuxtApp.hook('app:mounted', () => {
      if (!needsImmediateCapture) {
        const runCapture = () => captureBrowserAcquisition()
        if (typeof requestIdleCallback === 'function')
          requestIdleCallback(runCapture, { timeout: 2500 })
        else
          setTimeout(runCapture, 150)
      }
      void resume('session_recovery')
    })
    const online = () => void resume('online')
    window.addEventListener('online', online)
    if (import.meta.hot)
      import.meta.hot.dispose(() => window.removeEventListener('online', online))
  },
})
