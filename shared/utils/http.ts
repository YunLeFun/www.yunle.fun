/** A configured HTTP root may include a path prefix, never credentials or a query. */
export function normalizeHttpBase(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!/^https?:\/\/[^/]/i.test(raw) || /[\\?#\s]/.test(raw))
    return ''
  try {
    const url = new URL(raw)
    if (url.username || url.password)
      return ''
    return url.origin + url.pathname.replace(/\/+$/, '')
  }
  catch {
    return ''
  }
}

/** Some gateways return a failure envelope with an HTTP 200 status. */
export function isFailureEnvelope(value: object) {
  return 'error' in value
    || ('ok' in value && value.ok === false)
    || ('success' in value && value.success === false)
    || ('statusCode' in value && typeof value.statusCode === 'number' && value.statusCode >= 400)
}

/** Cover response-body reads too, even when the transport ignores abort. */
export async function withRequestDeadline<T>(ms: number, request: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = Object.assign(new Error(`Request timed out after ${ms}ms`), {
        name: 'TimeoutError',
        code: 'ETIMEDOUT',
      })
      reject(error)
      controller.abort(error)
    }, ms)
  })
  try {
    return await Promise.race([request(controller.signal), deadline])
  }
  finally {
    clearTimeout(timer)
  }
}
