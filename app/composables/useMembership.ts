import type { MembershipRecord, MembershipState } from '~/types/membership'
import { useIntervalFn, useTimestamp } from '@vueuse/core'

/**
 * 由会员记录派生出前端可直接消费的会员状态。
 */
function deriveState(record: MembershipRecord | null, now: number): MembershipState | null {
  if (!record)
    return null
  const expireAt = Math.max(record.expireAt, record.accessExpireAt ?? 0)
  const remainingMs = Math.max(0, expireAt - now)
  return {
    ...record,
    paidExpireAt: record.expireAt,
    expireAt,
    active: remainingMs > 0,
    remainingMs,
  }
}

/**
 * 会员状态 composable
 *
 * - SSR 安全：模块层不直接读取浏览器会话
 * - 全局共享：通过 useState 在多个组件间复用同一份状态
 * - 与 useTcbAuth 联动：用户登出时自动清空
 */
export function useMembership() {
  const nuxtApp = useNuxtApp()
  const callRest = useYunleRest()
  const { user } = useTcbAuth()

  const record = useState<MembershipRecord | null>('membership_record', () => null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const now = useTimestamp({ scheduler: update => useIntervalFn(update, 60_000) })

  const state = computed(() => deriveState(record.value, now.value))
  const isActive = computed(() => !!state.value?.active)

  async function refresh(options: { throwOnError?: boolean, force?: boolean } = {}): Promise<MembershipRecord | null> {
    if (!user.value) {
      record.value = null
      return null
    }
    if (import.meta.server) {
      return record.value
    }
    const requestedUserId = user.value.id
    const inflight = nuxtApp._membershipRefreshInflight as { userId: string, promise: Promise<MembershipRecord | null> } | undefined
    if (!options.force && !options.throwOnError && inflight?.userId === requestedUserId)
      return inflight.promise

    const run = (async () => {
      loading.value = true
      error.value = null
      try {
        const value = await callRest<unknown>('/v1/account/membership', { method: 'GET', requiresAuth: true })
        if (user.value?.id !== requestedUserId)
          return null
        record.value = value && typeof value === 'object' ? value as MembershipRecord : null
        return record.value
      }
      catch (err) {
        if (user.value?.id !== requestedUserId)
          return null
        error.value = err instanceof Error ? err.message : '获取会员状态失败'
        console.warn('[useMembership] refresh failed:', err)
        if (options.throwOnError)
          throw err
        return record.value
      }
      finally {
        if (user.value?.id === requestedUserId)
          loading.value = false
      }
    })()

    const entry = { userId: requestedUserId, promise: run }
    nuxtApp._membershipRefreshInflight = entry
    try {
      return await run
    }
    finally {
      if (nuxtApp._membershipRefreshInflight === entry)
        nuxtApp._membershipRefreshInflight = undefined
    }
  }

  function clear() {
    record.value = null
    error.value = null
    loading.value = false
  }

  // 用户变化时自动刷新
  watch(
    () => user.value?.id,
    (newId, oldId) => {
      if (newId !== oldId) {
        clear()
        if (newId)
          refresh()
      }
    },
    { immediate: false },
  )

  return {
    record: readonly(record),
    state,
    isActive,
    loading: readonly(loading),
    error: readonly(error),
    refresh,
    clear,
  }
}
