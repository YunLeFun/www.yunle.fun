import { isTestAccountFeatureRestriction } from '~/utils/account-feature-restriction'
import { FinanceHttpError } from '~/utils/yunle-finance-http'

const CST_OFFSET_MS = 8 * 60 * 60 * 1000
const SIGNIN_DATE_STORAGE_PREFIX = 'ylf:signin:date:'
const SIGNIN_FRESH_TTL_MS = 30_000

function todayCstDateKey(): string {
  return new Date(Date.now() + CST_OFFSET_MS).toISOString().slice(0, 10)
}

function readSignInDateMemo(uid: string): string | null {
  if (typeof localStorage === 'undefined')
    return null
  try {
    return localStorage.getItem(`${SIGNIN_DATE_STORAGE_PREFIX}${uid}`)
  }
  catch {
    return null
  }
}

function writeSignInDateMemo(uid: string, dateKey: string): void {
  if (typeof localStorage === 'undefined')
    return
  try {
    localStorage.setItem(`${SIGNIN_DATE_STORAGE_PREFIX}${uid}`, dateKey)
  }
  catch {}
}

function clearSignInDateMemo(uid: string): void {
  if (typeof localStorage === 'undefined')
    return
  try {
    localStorage.removeItem(`${SIGNIN_DATE_STORAGE_PREFIX}${uid}`)
  }
  catch {}
}

function isSyntheticRestrictionError(err: unknown): boolean {
  return err instanceof FinanceHttpError
    && (err.code === 'synthetic_action_forbidden' || isTestAccountFeatureRestriction(err.data))
}

/**
 * 每日签到 composable。
 *
 * - 对接 account-api 的 `signIn` / `getSignInStatus`
 * - 免费 1 / 会员 2 云币，按东八区每日一次（服务端幂等）
 * - 签到成功后刷新全局云币余额（useCoin）
 */

export interface SignInStatus {
  signedToday: boolean
  /** 今日（应）得云币数 */
  reward: number
  /** 东八区日期 key（YYYY-MM-DD） */
  dateKey: string
  isMember: boolean
  /** 当前连续签到天数 */
  currentStreak: number
  /** 历史最长连续天数 */
  longestStreak: number
  /** 本周期内进度（1..weekLen；0=尚未开始 / 已断签） */
  weekProgress: number
  /** 一个周期的天数（周循环日历格子数） */
  weekLen: number
  /** 满一个周期的里程碑额外奖励云币 */
  milestoneReward: number
}

export interface SignInResult {
  balance: number
  reward: number
  alreadySigned: boolean
  dateKey: string
  isMember: boolean
  currentStreak: number
  longestStreak: number
  weekProgress: number
  weekLen: number
  milestoneReward: number
  /** 本次真正发放里程碑时非空，供前端庆祝 */
  milestone: { streak: number, bonus: number } | null
}

/** 签到历史中的一天（供热力图日历） */
export interface SignInDay {
  /** 东八区日期 key（YYYY-MM-DD） */
  dateKey: string
  /** 当天签到领取的云币（1 免费 / 2 会员） */
  coins: number
  isMember: boolean
  /** 当天是否达成 7 天里程碑 */
  milestone: boolean
}

export function useSignIn() {
  const nuxtApp = useNuxtApp()
  const callRest = useYunleRest()
  const { user } = useTcbAuth()
  const coin = useCoin()

  const status = useState<SignInStatus | null>('signin_status', () => null)
  const loading = ref(false)
  const submitting = ref(false)
  /** 自动领取去重：记录已尝试自动领取的 uid（每个用户每次会话仅一次） */
  const autoClaimedFor = useState<string | null>('signin_auto_claimed_uid', () => null)
  /** 签到历史（近一年），供热力图日历 */
  const history = useState<SignInDay[]>('signin_history', () => [])
  const historyVersion = useState<number>('signin_history_version', () => 0)
  const historyLoading = ref(false)
  const restrictedFor = useState<string | null>('signin_restricted_uid', () => null)
  const stateUserId = useState<string | null>('signin_state_uid', () => null)
  const statusLoadedAt = useState<number>('signin_status_loaded_at', () => 0)
  const historyLoadedAt = useState<number>('signin_history_loaded_at', () => 0)
  const restricted = computed(() => !!user.value?.id && restrictedFor.value === user.value.id)

  function resetSignInState(uid: string | null) {
    stateUserId.value = uid
    status.value = null
    history.value = []
    historyVersion.value = 0
    restrictedFor.value = null
    autoClaimedFor.value = null
    statusLoadedAt.value = 0
    historyLoadedAt.value = 0
  }

  watch(() => user.value?.id ?? null, (uid) => {
    if (stateUserId.value === uid)
      return
    resetSignInState(uid)
  }, { immediate: true, flush: 'sync' })

  function acceptRestriction(value: unknown, uid: string) {
    if (!isTestAccountFeatureRestriction(value))
      return false
    restrictedFor.value = uid
    status.value = null
    history.value = []
    statusLoadedAt.value = 0
    historyLoadedAt.value = 0
    return true
  }

  const signedToday = computed(() => !!status.value?.signedToday)
  const reward = computed(() => status.value?.reward ?? 1)
  const currentStreak = computed(() => status.value?.currentStreak ?? 0)
  const longestStreak = computed(() => status.value?.longestStreak ?? 0)
  const weekProgress = computed(() => status.value?.weekProgress ?? 0)
  const weekLen = computed(() => status.value?.weekLen ?? 7)
  const milestoneReward = computed(() => status.value?.milestoneReward ?? 10)

  /** 拉取今日签到态（只读） */
  async function fetchStatus(userId?: string, options?: { force?: boolean }): Promise<SignInStatus | null> {
    const uid = userId ?? user.value?.id
    if (!uid || import.meta.server || restrictedFor.value === uid) {
      return null
    }
    if (stateUserId.value !== uid) {
      if (stateUserId.value !== null)
        resetSignInState(uid)
      else
        stateUserId.value = uid
    }
    if (
      !options?.force
      && status.value
      && status.value.dateKey === todayCstDateKey()
      && statusLoadedAt.value > 0
      && Date.now() - statusLoadedAt.value < SIGNIN_FRESH_TTL_MS
    ) {
      return status.value
    }
    const inflight = nuxtApp._signInStatusInflight as { userId: string, promise: Promise<SignInStatus | null> } | undefined
    if (inflight?.userId === uid)
      return inflight.promise

    const run = (async () => {
      loading.value = true
      try {
        const raw = await callRest<unknown>(
          '/v1/account/signin/status',
          { method: 'GET', query: { restrictionResponse: 'v1' }, requiresAuth: true },
        )
        if ((user.value?.id && user.value.id !== uid) || acceptRestriction(raw, uid))
          return null
        const result = raw as SignInStatus
        if (typeof result?.signedToday !== 'boolean')
          throw new Error('签到状态响应无效')
        status.value = result
        statusLoadedAt.value = Date.now()
        if (result.signedToday && result.dateKey === todayCstDateKey())
          writeSignInDateMemo(uid, result.dateKey)
        return status.value
      }
      catch (err) {
        if ((!user.value?.id || user.value.id === uid) && isSyntheticRestrictionError(err)) {
          acceptRestriction({ ok: false, code: 'synthetic_action_forbidden' }, uid)
          return null
        }
        console.warn('[useSignIn] fetchStatus failed:', err)
        return null
      }
      finally {
        loading.value = false
      }
    })()

    const entry = { userId: uid, promise: run }
    nuxtApp._signInStatusInflight = entry
    try {
      return await run
    }
    finally {
      if (nuxtApp._signInStatusInflight === entry)
        nuxtApp._signInStatusInflight = undefined
    }
  }

  /** 拉取签到历史（近一年，只读），供热力图日历 */
  async function fetchHistory(userId?: string, options?: { force?: boolean }): Promise<SignInDay[]> {
    const uid = userId ?? user.value?.id
    if (!uid || import.meta.server || restrictedFor.value === uid) {
      return []
    }
    if (stateUserId.value !== uid) {
      if (stateUserId.value !== null)
        resetSignInState(uid)
      else
        stateUserId.value = uid
    }
    if (
      !options?.force
      && historyLoadedAt.value > 0
      && Date.now() - historyLoadedAt.value < SIGNIN_FRESH_TTL_MS
    ) {
      return history.value
    }
    const inflight = nuxtApp._signInHistoryInflight as { userId: string, promise: Promise<SignInDay[]> } | undefined
    if (inflight?.userId === uid)
      return inflight.promise

    const run = (async () => {
      historyLoading.value = true
      try {
        const raw = await callRest<unknown>(
          '/v1/account/signin/history',
          { method: 'GET', query: { restrictionResponse: 'v1' }, requiresAuth: true },
        )
        if ((user.value?.id && user.value.id !== uid) || acceptRestriction(raw, uid))
          return []
        const result = raw as { days?: SignInDay[] }
        if (!Array.isArray(result?.days))
          throw new Error('签到历史响应无效')
        history.value = result.days
        historyLoadedAt.value = Date.now()
        return history.value
      }
      catch (err) {
        if ((!user.value?.id || user.value.id === uid) && isSyntheticRestrictionError(err)) {
          acceptRestriction({ ok: false, code: 'synthetic_action_forbidden' }, uid)
          return []
        }
        console.warn('[useSignIn] fetchHistory failed:', err)
        return []
      }
      finally {
        historyLoading.value = false
      }
    })()

    const entry = { userId: uid, promise: run }
    nuxtApp._signInHistoryInflight = entry
    try {
      return await run
    }
    finally {
      if (nuxtApp._signInHistoryInflight === entry)
        nuxtApp._signInHistoryInflight = undefined
    }
  }

  /** 执行签到（幂等，当日重复返回 alreadySigned） */
  async function signIn(): Promise<SignInResult | null> {
    const uid = user.value?.id
    if (!uid || import.meta.server)
      throw new Error('请先登录')
    if (restricted.value)
      return null
    submitting.value = true
    try {
      const raw = await callRest<unknown>(
        '/v1/account/signin',
        { method: 'POST', query: { restrictionResponse: 'v1' }, requiresAuth: true },
      )
      if (user.value?.id !== uid || acceptRestriction(raw, uid)) {
        clearSignInDateMemo(uid)
        return null
      }
      const result = raw as SignInResult
      if (typeof result?.alreadySigned !== 'boolean' || !Number.isSafeInteger(result.reward))
        throw new Error('签到响应无效')
      status.value = {
        signedToday: true,
        reward: result.reward,
        dateKey: result.dateKey,
        isMember: result.isMember,
        currentStreak: result.currentStreak,
        longestStreak: result.longestStreak,
        weekProgress: result.weekProgress,
        weekLen: result.weekLen,
        milestoneReward: result.milestoneReward,
      }
      statusLoadedAt.value = Date.now()
      if (result.dateKey)
        writeSignInDateMemo(uid, result.dateKey)
      if (!result.alreadySigned) {
        historyLoadedAt.value = 0
        historyVersion.value += 1
        notifyWalletChange()
        await coin.refresh({ force: true })
      }
      return result
    }
    catch (err) {
      clearSignInDateMemo(uid)
      if (user.value?.id === uid && isSyntheticRestrictionError(err)) {
        acceptRestriction({ ok: false, code: 'synthetic_action_forbidden' }, uid)
        return null
      }
      throw err
    }
    finally {
      submitting.value = false
    }
  }

  /**
   * 登录后自动领取今日签到（方案 B：去手动签到）。
   *
   * - 仅客户端、需真实登录态（匿名 uid 由 account-api 入口拦截，不会落到这里）
   * - 每个用户每次会话仅尝试一次（uid 维度去重），避免 onMounted 与 watch / 路由切换重复触发
   * - 复用幂等的 signIn —— 同一东八区自然日只入账一次，重复调用安全
   *
   * @returns 实际入账结果；已尝试过 / 未登录 / 失败时返回 null（由调用方决定是否 toast）
   */
  async function autoClaim(): Promise<SignInResult | null> {
    if (!import.meta.client)
      return null
    const uid = user.value?.id
    if (!uid)
      return null
    if (autoClaimedFor.value === uid)
      return null
    const todayKey = todayCstDateKey()
    if (status.value?.signedToday && (!status.value.dateKey || status.value.dateKey === todayKey)) {
      autoClaimedFor.value = uid
      return null
    }
    if (readSignInDateMemo(uid) === todayKey) {
      autoClaimedFor.value = uid
      return null
    }
    const inflightStatus = nuxtApp._signInStatusInflight as { userId: string, promise: Promise<SignInStatus | null> } | undefined
    if (inflightStatus?.userId === uid) {
      await inflightStatus.promise.catch(() => null)
      if (user.value?.id !== uid)
        return null
      if (status.value?.signedToday && (!status.value.dateKey || status.value.dateKey === todayKey)) {
        autoClaimedFor.value = uid
        return null
      }
    }
    autoClaimedFor.value = uid // 先占位，避免并发重复领取
    try {
      return await signIn()
    }
    catch (err) {
      autoClaimedFor.value = null // 失败放行，登录态再次变化时可重试（手动按钮亦可兜底）
      console.warn('[useSignIn] autoClaim failed:', err)
      return null
    }
  }

  return {
    restricted,
    status: readonly(status),
    signedToday,
    reward,
    currentStreak,
    longestStreak,
    weekProgress,
    weekLen,
    milestoneReward,
    history: readonly(history),
    historyReady: computed(() => historyLoadedAt.value > 0),
    historyVersion: readonly(historyVersion),
    historyLoading: readonly(historyLoading),
    loading: readonly(loading),
    submitting: readonly(submitting),
    fetchStatus,
    fetchHistory,
    signIn,
    autoClaim,
  }
}
