export type AccountAccessState
  = | 'active'
    | 'deletion_pending'
    | 'deletion_finalizing'
    | 'admin_banned'
    | 'unavailable'

export type AccountAccessUnavailableReason
  = | 'network'
    | 'timeout'
    | 'server'
    | 'session_expired'
    | 'invalid_response'

export interface AccountAccessStatus {
  state: AccountAccessState
  restricted: boolean
  unavailableReason?: AccountAccessUnavailableReason
  recoverable?: boolean
  requestedAt?: number | null
  scheduledAt?: number | null
  reasonCode?: string
  publicReason?: string
  caseId?: string | null
  appealUrl?: string
  startedAt?: number | null
  expiresAt?: number | null
  permanent?: boolean
}

const ACTIVE_ACCESS: AccountAccessStatus = { state: 'active', restricted: false }
const UNAVAILABLE_ACCESS: AccountAccessStatus = { state: 'unavailable', restricted: true }
const ACCESS_CACHE_TTL_MS = 30_000
const SAME_ORIGIN_ACCESS_PATH = '/api/account/access'
const SAME_ORIGIN_TIMEOUT_MS = 8_000
const RETRY_DELAY_MS = 400
const MAX_RETRYABLE_ATTEMPTS = 2
const RESTRICTED_STATES = new Set<AccountAccessState>([
  'deletion_pending',
  'deletion_finalizing',
  'admin_banned',
])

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
  if (!response || typeof response !== 'object')
    return { ...UNAVAILABLE_ACCESS }
  const outer = response as Record<string, unknown>
  const candidate = outer.result && typeof outer.result === 'object'
    ? outer.result as Record<string, unknown>
    : outer
  const state = candidate.state as AccountAccessState
  const restricted = candidate.restricted
  const valid = (state === 'active' && restricted === false)
    || (RESTRICTED_STATES.has(state) && restricted === true)
    || (state === 'unavailable' && restricted === true)
  return valid
    ? candidate as unknown as AccountAccessStatus
    : { ...UNAVAILABLE_ACCESS }
}

export function useAccountAccess() {
  const auth = useYunleAuthClient()
  const callRest = useYunleRest()
  const access = useState<AccountAccessStatus>('account_access', () => ({ ...ACTIVE_ACCESS }))
  const loading = useState<boolean>('account_access_loading', () => false)
  const loadedFor = useState<string | null>('account_access_loaded_for', () => null)
  const loadedAt = useState<number>('account_access_loaded_at', () => 0)

  async function fetchAccountAccessPayload(): Promise<unknown> {
    const { data: sessionData } = await auth.getSession()
    const token = typeof sessionData?.session?.access_token === 'string'
      ? sessionData.session.access_token.trim()
      : ''

    const sameOriginResponse = await $fetch.raw<unknown>(SAME_ORIGIN_ACCESS_PATH, {
      method: 'GET',
      headers: token ? { authorization: `Bearer ${token}` } : {},
      ignoreResponseError: true,
      timeout: SAME_ORIGIN_TIMEOUT_MS,
      retry: 0,
    })

    if (sameOriginResponse.status === 404 || sameOriginResponse.status === 405) {
      return await callRest<unknown>(
        '/v1/account/access',
        { method: 'GET', requiresAuth: true },
      )
    }

    if (!sameOriginResponse.ok) {
      throw Object.assign(new Error('账号状态核验失败'), {
        statusCode: sameOriginResponse.status,
      })
    }

    return sameOriginResponse._data
  }

  async function refresh(userId?: string, force = false) {
    if (import.meta.server) {
      access.value = { ...UNAVAILABLE_ACCESS }
      return access.value
    }
    if (!force
      && userId
      && loadedFor.value === userId
      && Date.now() - loadedAt.value < ACCESS_CACHE_TTL_MS) {
      return access.value
    }

    loading.value = true
    try {
      let sessionRefreshed = false
      let retryableAttempts = 0

      for (;;) {
        try {
          const response = await fetchAccountAccessPayload()
          const normalized = normalizeAccountAccessResponse(response)
          if (normalized.state === 'unavailable') {
            access.value = { ...normalized, unavailableReason: 'invalid_response' }
            return access.value
          }
          access.value = normalized
          loadedFor.value = userId || loadedFor.value
          loadedAt.value = Date.now()
          return access.value
        }
        catch (error) {
          const reason = classifyAccountAccessError(error)
          if (reason === 'session_expired') {
            if (!sessionRefreshed && typeof auth.refreshSession === 'function') {
              sessionRefreshed = true
              const refreshed = await auth.refreshSession().catch(() => null)
              if (refreshed?.accessToken)
                continue
            }
            access.value = { ...UNAVAILABLE_ACCESS, unavailableReason: 'session_expired' }
            return access.value
          }

          retryableAttempts += 1
          if (retryableAttempts < MAX_RETRYABLE_ATTEMPTS) {
            await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS))
            continue
          }

          console.error('[account-access] 状态读取失败:', error)
          access.value = { ...UNAVAILABLE_ACCESS, unavailableReason: reason }
          return access.value
        }
      }
    }
    finally {
      loading.value = false
    }
  }

  async function recoverAccount() {
    if (import.meta.server)
      throw new Error('账号服务暂不可用')
    loading.value = true
    try {
      await callRest(
        '/v1/account/deletion',
        { method: 'DELETE', requiresAuth: true },
      )
      access.value = { ...ACTIVE_ACCESS }
      loadedAt.value = Date.now()
      return access.value
    }
    finally {
      loading.value = false
    }
  }

  function clear() {
    access.value = { ...ACTIVE_ACCESS }
    loadedFor.value = null
    loadedAt.value = 0
    loading.value = false
  }

  return {
    access: readonly(access),
    loading: readonly(loading),
    refresh,
    recoverAccount,
    clear,
  }
}
