const DEFAULT_AUTH_ORIGIN = 'https://auth.yunle.fun'

function resolveSafeAuthOrigin(rawOrigin?: string): string {
  const candidate = rawOrigin?.trim()
  if (!candidate)
    return DEFAULT_AUTH_ORIGIN
  try {
    const parsed = new URL(candidate)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:')
      return parsed.origin
  }
  catch {
    // Fall back to default auth origin if config value is malformed.
  }
  return DEFAULT_AUTH_ORIGIN
}

export function contactSettingsUrl(
  mode: string,
  uid: string | undefined,
  channel: 'email' | 'phone',
  authOrigin?: string,
) {
  if (mode !== 'postgres' || !uid)
    return undefined
  const url = new URL('/account/contacts', resolveSafeAuthOrigin(authOrigin))
  url.hash = new URLSearchParams({ uid, channel }).toString()
  return url.href
}

export function securitySettingsUrl(mode: string, uid: string | undefined, authOrigin?: string) {
  if (mode !== 'postgres' || !uid)
    return undefined
  return new URL('/account/security', resolveSafeAuthOrigin(authOrigin)).href
}
