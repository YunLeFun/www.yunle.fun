import { parseAuthEntry } from '~/utils/auth-entry'

/**
 * 登录 / 注册页共用的来路信息：从 ?redirect= 解析出要回到的页面或设备授权页，
 * 供标题和来源横幅使用。
 */
export function useAuthEntry() {
  const router = useRouter()
  const nuxtApp = useNuxtApp()
  // 预渲染的 /login HTML 在所有查询参数下共用，接管后再显示实际来路。
  const canReadQuery = shallowRef(import.meta.client && (!nuxtApp.isHydrating || nuxtApp.payload.serverRendered !== true))
  onMounted(() => {
    canReadQuery.value = true
  })
  const destination = computed(() => canReadQuery.value ? authReturnTarget(router.currentRoute.value) : '/')
  const entry = computed(() => parseAuthEntry(destination.value))

  const destinationName = computed(() => {
    const value = entry.value
    if (value.kind === 'device')
      return '桌面应用'
    if (value.kind === 'page')
      return value.label
    return null
  })

  return { entry, destinationName, destination }
}
