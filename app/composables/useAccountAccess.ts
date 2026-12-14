import type {
  AccountAccessState,
  AccountAccessStatus,
  AccountAccessUnavailableReason,
} from '../../shared/utils/account-access'
import { sanitizeAccountAccessPayload } from '../../shared/utils/account-access'
import { withRequestDeadline } from '../../shared/utils/http'

export type {
  AccountAccessState,
  AccountAccessStatus,
  AccountAccessUnavailableReason,
}

interface AccessChecks {
  userId?: string
  latest?: Promise<AccountAccessStatus>
  updatedAt?: number
}

const ACTIVE_ACCESS: AccountAccessStatus = { state: 'active', restricted: false }
const UNAVAILABLE_ACCESS: AccountAccessStatus = { state: 'unavailable', restricted: true }
const ACCESS_CACHE_TTL_MS = 30_000
const SAME_ORIGIN_ACCESS_PATH = '/api/account/access'
const SAME_ORIGIN_TIMEOUT_MS = 8_000
const RETRY_DELAY_MS = 400
const MAX_RETRYABLE_ATTEMPTS = 2
// Only checks in the same uninterrupted session may follow a newer result.
const checksByApp = new WeakMap<object, AccessChecks>()

function extractHttpStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object')
    return undefined
  const record = error as Record<string, unknown>
  if (typeof record.httpStatus === 'number')
    return record.httpStatus
  if (typeof record.statusCode === 'number')
    return record.statusCode
  if (typeof record.status === 'number')
    return record.status
  const response = record.response
  if (response && typeof response === 'object') {
    const status = (response as Record<string, unknown>).status
    if (typeof status === 'number')
      return status
  }
  return undefined
}

function isTimeoutError(error: unknown): boolean {
  if (!error || typeof error !== 'object')
    return false
  const record = error as { name?: unknown, message?: unknown }
  const name = typeof record.name === 'string' ? record.name : ''
  if (name === 'TimeoutError' || name === 'AbortError')
    return true
  const message = typeof record.message === 'string' ? record.message : ''
  return /timeout|timed out|aborted/i.test(message)
}

export function classifyAccountAccessError(
  error: unknown,
  httpStatus = extractHttpStatus(error),
): AccountAccessUnavailableReason {
  if (httpStatus === 401)
    return 'session_expired'
  if (typeof httpStatus === 'number' && httpStatus >= 500)
    return 'server'
  if (isTimeoutError(error))
    return 'timeout'
  if (httpStatus === undefined)
    return 'network'
  return 'server'
}

/** 兼容历史 `{ result }` envelope；任何畸形响应均失败关闭，避免绕过服务端限制。 */
export function normalizeAccountAccessResponse(response: unknown): AccountAccessStatus {
  return sanitizeAccountAccessPayload(response) ?? { ...UNAVAILABLE_ACCESS }
}

export function useAccountAccess() {
  const nuxtApp = useNuxtApp()
  const auth = useYunleAuthClient()
  const callRest = useYunleRest()
  const access = useState<AccountAccessStatus>('account_access', () => ({ ...ACTIVE_ACCESS }))
  const loading = useState<boolean>('account_access_loading', () => false)

  async function fetchPayload(userId: string | undefined, current: () => boolean): Promise<unknown> {
    const { data } = await auth.getSession()
    if (!current())
      return null
    const session = data?.session
    const token = session?.access_token?.trim()
    if (userId && (!token || (session?.user?.id && session.user.id !== userId)))
      throw Object.assign(new Error('登录状态已变化'), { statusCode: 401 })

    const missing = Symbol('missing proxy')
    const payload = await withRequestDeadline(SAME_ORIGIN_TIMEOUT_MS, async (signal) => {
      const response = await fetch(SAME_ORIGIN_ACCESS_PATH, {
        method: 'GET',
        headers: token ? { authorization: `Bearer ${token}` } : undefined,
        credentials: 'same-origin',
        redirect: 'error',
        cache: 'no-store',
        signal,
      })
      if (!response.ok) {
        void response.body?.cancel().catch(() => {})
        if ((response.status === 404 || response.status === 405)
          && response.headers.get('x-account-access-proxy') !== '1') {
          return missing
        }
        throw Object.assign(new Error('账号状态核验失败'), { statusCode: response.status })
      }
      return response.json()
    })

    if (payload !== missing || !current())
      return payload
    return callRest('/v1/account/access', { method: 'GET', requiresAuth: true, bearerToken: token })
  }

  async function check(userId: string | undefined, current: () => boolean): Promise<AccountAccessStatus> {
    let renewed = false
    let attempts = 0
    while (current()) {
      try {
        const status = normalizeAccountAccessResponse(await fetchPayload(userId, current))
        return status.state === 'unavailable' ? { ...status, unavailableReason: 'invalid_response' } : status
      }
      catch (error) {
        if (!current())
          break
        if (error instanceof SyntaxError)
          return { ...UNAVAILABLE_ACCESS, unavailableReason: 'invalid_response' }
        const httpStatus = extractHttpStatus(error)
        const reason = classifyAccountAccessError(error, httpStatus)
        if (reason === 'session_expired' && !renewed) {
          renewed = true
          const refreshed = await auth.refreshSession?.(userId)?.catch(() => null)
          if (refreshed?.accessToken && (!userId || refreshed.userId === userId))
            continue
        }
        if ((!httpStatus || httpStatus >= 500) && ++attempts < MAX_RETRYABLE_ATTEMPTS) {
          await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS))
          continue
        }
        return { ...UNAVAILABLE_ACCESS, unavailableReason: reason }
      }
    }
    return { ...UNAVAILABLE_ACCESS }
  }

  async function refresh(userId?: string, force = false): Promise<AccountAccessStatus> {
    if (import.meta.server)
      return { ...UNAVAILABLE_ACCESS }

    const previous = checksByApp.get(nuxtApp)
    const checks: AccessChecks = previous && previous.userId === userId ? previous : { userId }
    if (!force && checks.latest && (loading.value || (userId && checks.updatedAt && Date.now() - checks.updatedAt < ACCESS_CACHE_TTL_MS)))
      return checks.latest

    if (previous && checks !== previous)
      access.value = { ...UNAVAILABLE_ACCESS }
    checksByApp.set(nuxtApp, checks)
    loading.value = true
    checks.updatedAt = undefined
    const run: Promise<AccountAccessStatus> = Promise.resolve().then(async () => {
      const current = (): boolean => checksByApp.get(nuxtApp) === checks && checks.latest === run
      const status = await check(userId, current)
      if (checksByApp.get(nuxtApp) !== checks)
        return { ...UNAVAILABLE_ACCESS }
      if (checks.latest !== run)
        return checks.latest ?? { ...UNAVAILABLE_ACCESS }
      access.value = status
      if (status.state !== 'unavailable')
        checks.updatedAt = Date.now()
      loading.value = false
      return status
    })
    checks.latest = run
    return run
  }

  async function recoverAccount(userId: string): Promise<AccountAccessStatus> {
    const checks = checksByApp.get(nuxtApp)
    if (import.meta.server || !userId || checks?.userId !== userId || loading.value || !access.value.recoverable)
      throw new Error('账号服务暂不可用')
    const prior = checks.latest
    const current = () => checksByApp.get(nuxtApp) === checks && checks.latest === prior
    loading.value = true
    try {
      await callRest('/v1/account/deletion', { method: 'DELETE', requiresAuth: true })
      // Cancellation alone is not proof that all account restrictions are gone.
      return current() ? await refresh(userId, true) : { ...UNAVAILABLE_ACCESS }
    }
    finally {
      if (current())
        loading.value = false
    }
  }

  function clear() {
    checksByApp.delete(nuxtApp)
    access.value = { ...ACTIVE_ACCESS }
    loading.value = false
  }

  return { access: readonly(access), loading: readonly(loading), refresh, recoverAccount, clear }
}
