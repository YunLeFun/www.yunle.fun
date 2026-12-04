import { readPendingAcquisition } from '~/utils/acquisition-pending'
import { captureBrowserAcquisition } from '~/utils/acquisition-storage'

export default defineNuxtPlugin({
  name: 'acquisition',
  enforce: 'pre',
  setup(nuxtApp) {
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
    nuxtApp.hook('app:mounted', () => void resume('session_recovery'))
    const online = () => void resume('online')
    window.addEventListener('online', online)
    if (import.meta.hot)
      import.meta.hot.dispose(() => window.removeEventListener('online', online))
  },
})
