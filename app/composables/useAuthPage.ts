import { navigateAfterAuth } from '~/utils/authNavigation'

export function useAuthPage(screen: 'login' | 'signup') {
  const { startLogin, loading, isAuthenticated } = useTcbAuth()
  const router = useRouter()
  const toast = useAppToast()
  const { entry, destination } = useAuthEntry()
  const alternateLink = computed(() => authLink(screen === 'login' ? '/signup' : '/login', destination.value))
  const redirecting = shallowRef(false)

  onMounted(() => {
    if (isAuthenticated.value)
      void navigateAfterAuth(router, toast, destination.value)
  })

  async function start() {
    if (redirecting.value || loading.value)
      return
    redirecting.value = true
    try {
      await startLogin({
        redirect: destination.value,
        ...(screen === 'signup' ? { screenHint: 'signup' as const } : {}),
      })
    }
    catch {
      redirecting.value = false
      toast.add({
        title: screen === 'login' ? '无法跳转登录页' : '无法跳转注册页',
        description: '请稍后重试',
        color: 'error',
      })
    }
  }

  return { entry, alternateLink, loading, redirecting, start }
}
