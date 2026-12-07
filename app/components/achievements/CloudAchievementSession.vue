<script setup lang="ts">
import type { CloudAchievementEvent } from '~/types/cloud-achievements'

const route = useRoute()
const { refresh, record, restricted } = useCloudAchievements()
const historyVersion = useState<number>('signin_history_version', () => 0)
const user = useState<{ id?: string } | null>('auth_user', () => null)
let idleHandle: number | ReturnType<typeof setTimeout> | undefined
let idleUsesRic = false

function cancelDeferredRefresh() {
  if (idleHandle === undefined)
    return
  if (idleUsesRic && typeof cancelIdleCallback === 'function')
    cancelIdleCallback(idleHandle as number)
  else
    clearTimeout(idleHandle as ReturnType<typeof setTimeout>)
  idleHandle = undefined
}

function needsImmediateRefresh(path: string) {
  return path === '/clouds' || path.startsWith('/profile')
}

function scheduleInitialRefresh() {
  if (needsImmediateRefresh(route.path)) {
    void refresh()
    return
  }
  cancelDeferredRefresh()
  const run = () => {
    idleHandle = undefined
    void refresh()
  }
  if (typeof requestIdleCallback === 'function') {
    idleUsesRic = true
    idleHandle = requestIdleCallback(run, { timeout: 2500 })
  }
  else {
    idleUsesRic = false
    idleHandle = setTimeout(run, 400)
  }
}

onUserSession(scheduleInitialRefresh)
watch(() => route.path, (path) => {
  if (idleHandle !== undefined && needsImmediateRefresh(path)) {
    cancelDeferredRefresh()
    void refresh()
  }
})
watch(() => user.value?.id, (id, previous) => {
  if (id && previous) {
    cancelDeferredRefresh()
    void refresh()
  }
})
watch(historyVersion, (version, previous) => {
  if (version > previous) {
    cancelDeferredRefresh()
    void refresh()
  }
})

function onInteraction(event: Event) {
  if (!(event instanceof CustomEvent) || restricted.value)
    return
  const detail = event.detail as CloudAchievementEvent | undefined
  if (detail?.kind === 'poke' || (detail?.kind === 'explore' && typeof detail.appId === 'string'))
    void record(detail)
}
onMounted(() => window.addEventListener('ylf:cloud-achievement', onInteraction))
onUnmounted(() => {
  cancelDeferredRefresh()
  window.removeEventListener('ylf:cloud-achievement', onInteraction)
})
</script>

<template>
  <span hidden aria-hidden="true" />
</template>
