/**
 * 挂载后恢复用户的动效暂停偏好并同步系统 `prefers-reduced-motion: reduce`，
 * 向 `<html>` 写入或移除 `data-motion="paused"`（见 main.css 全局动效暂停规则）。
 * 在 `app:mounted` 后执行，确保 SSR 与首帧 hydration 标记完全一致。
 */
export default defineNuxtPlugin((nuxtApp) => {
  const { restorePreference, syncOsReducedMotion } = useMotionPreference()

  nuxtApp.hook('app:mounted', () => {
    restorePreference()

    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function')
      return
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = (event: MediaQueryListEvent) => {
      syncOsReducedMotion(event.matches)
    }
    if (typeof mediaQuery.addEventListener === 'function')
      mediaQuery.addEventListener('change', onChange)
  })
})
