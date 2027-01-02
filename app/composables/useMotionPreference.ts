export const MOTION_PREFERENCE_STORAGE_KEY = 'ylf:motion-preference:v1'
export const MOTION_PAUSED_VALUE = 'paused'

function getLocalStorage(): Storage | null {
  if (!import.meta.client || typeof window === 'undefined')
    return null
  try {
    return window.localStorage
  }
  catch {
    return null
  }
}

function readOsReducedMotion(): boolean {
  if (!import.meta.client || typeof window === 'undefined' || typeof window.matchMedia !== 'function')
    return false
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }
  catch {
    return false
  }
}

/**
 * 协调系统 `prefers-reduced-motion: reduce` 与用户主动暂停动画偏好。
 * 暂停时向 `<html>` 写入 `data-motion="paused"`，由全局 CSS 与轮播组件共同响应。
 */
export function useMotionPreference() {
  const osReduced = useState<boolean>('motion_preference_os_reduced', () => false)
  const userPaused = useState<boolean>('motion_preference_user_paused', () => false)
  const isPaused = computed(() => osReduced.value || userPaused.value)

  function applyToDocument() {
    if (!import.meta.client || typeof document === 'undefined')
      return
    if (isPaused.value) {
      if (document.documentElement.dataset.motion !== MOTION_PAUSED_VALUE)
        document.documentElement.dataset.motion = MOTION_PAUSED_VALUE
    }
    else if (document.documentElement.dataset.motion !== undefined) {
      delete document.documentElement.dataset.motion
    }
  }

  function persistUserPaused(paused: boolean) {
    const storage = getLocalStorage()
    if (!storage)
      return
    try {
      if (paused)
        storage.setItem(MOTION_PREFERENCE_STORAGE_KEY, MOTION_PAUSED_VALUE)
      else
        storage.removeItem(MOTION_PREFERENCE_STORAGE_KEY)
    }
    catch {
      // Ignore blocked or unavailable localStorage.
    }
  }

  function setPaused(paused: boolean) {
    userPaused.value = paused
    persistUserPaused(paused)
    applyToDocument()
  }

  function toggleMotion() {
    setPaused(!userPaused.value)
  }

  function syncOsReducedMotion(matches = readOsReducedMotion()) {
    osReduced.value = matches
    applyToDocument()
  }

  function restorePreference() {
    const storage = getLocalStorage()
    if (!storage) {
      userPaused.value = false
    }
    else {
      try {
        userPaused.value = storage.getItem(MOTION_PREFERENCE_STORAGE_KEY) === MOTION_PAUSED_VALUE
      }
      catch {
        userPaused.value = false
      }
    }
    osReduced.value = readOsReducedMotion()
    applyToDocument()
  }

  return {
    isPaused,
    osReduced,
    userPaused,
    setPaused,
    toggleMotion,
    syncOsReducedMotion,
    restorePreference,
  }
}
