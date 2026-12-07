import type { NotificationListResult } from '~/types/social'
import { isTestAccountFeatureRestriction } from '~/utils/account-feature-restriction'

const NOTIF_UNREAD_FRESH_TTL_MS = 15_000

/**
 * 站内通知 composable（MVP：关注通知）。
 *
 * - 对接 account-api 的 getUnreadCount / listNotifications / markNotificationsRead
 * - unread 用 useState 全局共享（铃铛红点与弹窗共用一份）
 */
export function useNotifications() {
  const nuxtApp = useNuxtApp()
  const callRest = useYunleRest()
  const { user } = useTcbAuth()

  const unread = useState<number>('notif_unread', () => 0)
  const unreadFetchedAt = useState<number>('notif_unread_fetched_at', () => 0)
  const unreadFetchedUid = useState<string | null>('notif_unread_fetched_uid', () => null)
  const userId = computed(() => user.value?.id ?? null)
  const restrictedFor = useState<string | null>('notif_restricted_uid', () => null)
  const stateUserId = useState<string | null>('notif_state_uid', () => null)
  const restricted = computed(() => !!userId.value && restrictedFor.value === userId.value)

  watch(userId, (uid) => {
    if (stateUserId.value === uid)
      return
    stateUserId.value = uid
    unread.value = 0
    unreadFetchedAt.value = 0
    unreadFetchedUid.value = null
    restrictedFor.value = null
  }, { immediate: true, flush: 'sync' })

  function acceptRestriction(value: unknown, uid: string) {
    if (!isTestAccountFeatureRestriction(value))
      return false
    restrictedFor.value = uid
    unread.value = 0
    return true
  }

  /** 拉取未读数（进站 / 登录态变化时调用） */
  async function refreshUnread(options: { force?: boolean } = {}) {
    const uid = userId.value
    if (!uid || import.meta.server || restricted.value) {
      return
    }
    if (
      !options.force
      && unreadFetchedUid.value === uid
      && Date.now() - unreadFetchedAt.value < NOTIF_UNREAD_FRESH_TTL_MS
    ) {
      return
    }

    const inflight = nuxtApp._notifUnreadInflight as { userId: string, promise: Promise<void> } | undefined
    if (!options.force && inflight?.userId === uid)
      return inflight.promise

    const run = (async () => {
      try {
        const rawResult = await callRest<{ unread: number }>(
          '/v1/social/notifications/unread-count',
          { method: 'GET', query: { restrictionResponse: 'v1' }, requiresAuth: true },
        )
        if (userId.value !== uid || acceptRestriction(rawResult, uid))
          return
        if (!Number.isSafeInteger(rawResult?.unread) || rawResult.unread < 0)
          throw new Error('通知未读数响应无效')
        unread.value = rawResult.unread
        unreadFetchedUid.value = uid
        unreadFetchedAt.value = Date.now()
      }
      catch (err) {
        console.warn('[useNotifications] getUnreadCount failed:', err)
      }
    })()

    const entry = { userId: uid, promise: run }
    nuxtApp._notifUnreadInflight = entry
    try {
      await run
    }
    finally {
      if (nuxtApp._notifUnreadInflight === entry)
        nuxtApp._notifUnreadInflight = undefined
    }
  }

  /** 通知列表分页 */
  async function list(params: { skip?: number, limit?: number } = {}): Promise<NotificationListResult> {
    const empty: NotificationListResult = { items: [], nextSkip: null }
    const uid = userId.value
    if (!uid || import.meta.server || restricted.value)
      return empty
    try {
      const rawResult = await callRest<NotificationListResult>(
        '/v1/social/notifications',
        { method: 'GET', query: { skip: params.skip ?? 0, limit: params.limit ?? 20, restrictionResponse: 'v1' }, requiresAuth: true },
      )
      if (userId.value !== uid || acceptRestriction(rawResult, uid))
        return empty
      if (!Array.isArray(rawResult?.items) || (rawResult.nextSkip !== null && (!Number.isSafeInteger(rawResult.nextSkip) || rawResult.nextSkip < 0)))
        throw new Error('通知列表响应无效')
      return rawResult
    }
    catch (err) {
      console.warn('[useNotifications] listNotifications failed:', err)
      throw err
    }
  }

  /** 标记已读（传 ids 标记指定，否则全部）；仅在服务端确认后更新未读数。 */
  async function markRead(ids?: string[]): Promise<boolean> {
    const uid = userId.value
    if (!uid || import.meta.server || restricted.value)
      return false
    try {
      const rawResult = await callRest<{ ok?: boolean }>(
        '/v1/social/notifications/read',
        { method: 'POST', query: { restrictionResponse: 'v1' }, body: ids !== undefined ? { ids } : {}, requiresAuth: true },
      )
      if (userId.value !== uid || acceptRestriction(rawResult, uid))
        return false
      if (rawResult?.ok !== true)
        throw new Error('通知已读响应无效')
      unread.value = ids?.length ? Math.max(0, unread.value - ids.length) : 0
      unreadFetchedUid.value = uid
      unreadFetchedAt.value = Date.now()
      return true
    }
    catch (err) {
      console.warn('[useNotifications] markRead failed:', err)
      throw err
    }
  }

  return { userId, unread, restricted, refreshUnread, list, markRead }
}
