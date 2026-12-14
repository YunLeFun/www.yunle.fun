import type { Router } from 'vue-router'
import type { useAppToast } from '~/composables/useAppToast'
import { authLocation } from '~/utils/authRoutes'

export async function navigateAfterAuth(
  router: Pick<Router, 'replace' | 'resolve'>,
  toast: Pick<ReturnType<typeof useAppToast>, 'add'>,
  destination: string,
) {
  try {
    await router.replace(authLocation(destination))
  }
  catch {
    // Nuxt can already reload the destination on a chunk error. A regular link
    // also lets the user recover if the current router cannot load the page.
    console.warn('[auth] 登录或绑定后页面加载失败')
    toast.add({
      id: 'auth-navigation-failed',
      title: '页面加载失败',
      description: '操作已完成，请重新打开目标页面。',
      color: 'warning',
      duration: 10_000,
      action: { label: '重新打开页面', href: router.resolve(destination).href },
    })
  }
}
