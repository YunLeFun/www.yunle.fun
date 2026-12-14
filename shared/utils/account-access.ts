import { isFailureEnvelope } from './http'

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

// Public reasons returned by the account restrictions API.
const BAN_REASONS = new Set(['abuse', 'chargeback', 'fraud', 'policy_violation', 'security', 'terms', 'other'])

const MAX_VALID_DATE_MS = 8_640_000_000_000_000

export function isValidAccessTimestamp(value: unknown): value is number {
  return typeof value === 'number'
    && Number.isSafeInteger(value)
    && Math.abs(value) <= MAX_VALID_DATE_MS
    && !Number.isNaN(new Date(value).getTime())
}

function optionalString(value: unknown, maxLen = 512): string | undefined {
  if (typeof value !== 'string')
    return undefined
  return value.length <= maxLen ? value : undefined
}

function optionalNullableString(value: unknown, maxLen = 256): string | null | undefined {
  if (value === null)
    return null
  return optionalString(value, maxLen)
}

function optionalNullableTimestamp(value: unknown): number | null | undefined {
  if (value === null)
    return null
  return isValidAccessTimestamp(value) ? value : undefined
}

export function sanitizeAppealUrl(value: unknown): string | undefined {
  if (typeof value !== 'string')
    return undefined
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > 512)
    return undefined
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.includes('\\'))
      return undefined
    try {
      const parsed = new URL(trimmed, 'https://www.yunle.fun')
      if (parsed.origin !== 'https://www.yunle.fun')
        return undefined
      const normalized = `${parsed.pathname}${parsed.search}${parsed.hash}`
      if (!normalized.startsWith('/') || normalized.startsWith('//') || normalized.includes('\\'))
        return undefined
      if (new URL(normalized, 'https://www.yunle.fun').origin !== 'https://www.yunle.fun')
        return undefined
      return normalized
    }
    catch {
      return undefined
    }
  }
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password)
      return undefined
    const host = parsed.hostname.toLowerCase()
    if (host !== 'yunle.fun' && !host.endsWith('.yunle.fun'))
      return undefined
    return parsed.href
  }
  catch {
    return undefined
  }
}

/** 校验并裁剪账号状态响应（兼容历史 `{ result }` envelope），过滤越界日期、危险 URL 与未知字段。 */
export function sanitizeAccountAccessPayload(payload: unknown): AccountAccessStatus | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) || isFailureEnvelope(payload))
    return null
  const outer = payload as Record<string, unknown>
  let candidate: Record<string, unknown>
  if (Object.hasOwn(outer, 'result')) {
    if (!outer.result || typeof outer.result !== 'object' || Array.isArray(outer.result)
      || isFailureEnvelope(outer.result) || 'state' in outer || 'restricted' in outer) {
      return null
    }
    candidate = outer.result as Record<string, unknown>
  }
  else {
    candidate = outer
  }

  const { state, restricted } = candidate
  if (!Object.hasOwn(candidate, 'state') || !Object.hasOwn(candidate, 'restricted'))
    return null
  if (state === 'active' && restricted === false)
    return { state, restricted }
  if (restricted !== true)
    return null

  if (state === 'deletion_pending' || state === 'deletion_finalizing') {
    const scheduledAt = optionalNullableTimestamp(candidate.scheduledAt)
    const requestedAt = optionalNullableTimestamp(candidate.requestedAt)
    const recoverable = state === 'deletion_pending'
    if (recoverable && (scheduledAt == null || candidate.recoverable !== true))
      return null
    return {
      state,
      restricted,
      recoverable,
      ...(scheduledAt !== undefined ? { scheduledAt } : {}),
      ...(requestedAt !== undefined ? { requestedAt } : {}),
    }
  }

  // 'unavailable' is a local failure state, never a valid upstream result.
  if (state !== 'admin_banned')
    return null
  const sanitized: AccountAccessStatus = { state, restricted }
  if (candidate.recoverable === false)
    sanitized.recoverable = false
  if (typeof candidate.reasonCode === 'string' && BAN_REASONS.has(candidate.reasonCode))
    sanitized.reasonCode = candidate.reasonCode
  const publicReason = optionalString(candidate.publicReason, 512)
  if (publicReason !== undefined)
    sanitized.publicReason = publicReason
  const caseId = optionalNullableString(candidate.caseId, 128)
  if (caseId !== undefined)
    sanitized.caseId = caseId
  const appealUrl = sanitizeAppealUrl(candidate.appealUrl)
  if (appealUrl !== undefined)
    sanitized.appealUrl = appealUrl
  const startedAt = optionalNullableTimestamp(candidate.startedAt)
  if (startedAt !== undefined)
    sanitized.startedAt = startedAt
  const expiresAt = optionalNullableTimestamp(candidate.expiresAt)
  if (expiresAt !== undefined)
    sanitized.expiresAt = expiresAt
  if (typeof candidate.permanent === 'boolean')
    sanitized.permanent = candidate.permanent

  return sanitized
}
