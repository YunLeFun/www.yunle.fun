const REMOVED_PUBLICATION_STATUSES = new Set(['delisted', 'suspended'])
const REMOVAL_HTTP_STATUSES = new Set([403, 410, 451])
const REMOVAL_REASON_CODES = new Set(['delisted', 'suspended'])
const REMOVAL_ERROR_CODES = new Set(['APP_DELISTED', 'APP_SUSPENDED'])

export function isRemovedPublicationStatus(status?: string | null): boolean {
  return Boolean(status && REMOVED_PUBLICATION_STATUSES.has(status.trim().toLowerCase()))
}

export function extractErrorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object')
    return undefined
  const record = error as Record<string, unknown>
  if (typeof record.statusCode === 'number')
    return record.statusCode
  if (typeof record.status === 'number')
    return record.status
  const response = record.response
  if (response && typeof response === 'object') {
    const status = (response as Record<string, unknown>).status
    return typeof status === 'number' ? status : undefined
  }
  return undefined
}

export function isConfirmedAppRemovalError(error: unknown): boolean {
  const status = extractErrorStatus(error)
  if (status && REMOVAL_HTTP_STATUSES.has(status))
    return true
  if (status !== 404 || !error || typeof error !== 'object')
    return false
  const record = error as Record<string, unknown>
  const outer = record.data && typeof record.data === 'object' ? record.data as Record<string, unknown> : undefined
  const nested = outer?.data && typeof outer.data === 'object' ? outer.data as Record<string, unknown> : undefined
  const reason = [outer?.reasonCode, nested?.reasonCode]
    .find((v): v is string => typeof v === 'string')
    ?.trim()
    .toLowerCase()
  if (reason && REMOVAL_REASON_CODES.has(reason))
    return true
  const code = [outer?.code, nested?.code]
    .find((v): v is string => typeof v === 'string')
    ?.trim()
    .toUpperCase()
  return Boolean(code && REMOVAL_ERROR_CODES.has(code))
}
