const PUBLIC_AUTH_ROUTE_EXACT = [
  '/',
  '/login',
  '/signup',
  '/auth/sso',
  '/auth/github',
  '/auth/callback',
  '/auth/cook-account',
  '/pricing',
  '/explore',
  '/download',
]

const PUBLIC_AUTH_ROUTE_PREFIXES = [
  '/claim',
  '/docs',
  '/blog',
  '/changelog',
  '/apps',
  '/developer',
  '/u',
]

const POST_LOGIN_REDIRECT_BLOCKLIST = [
  '/login',
  '/signup',
  '/auth/github',
  '/auth/callback',
  '/auth/cook-account',
]

export type AuthRestorationState = 'anonymous' | 'pending' | 'restorable'

export interface AuthRestorationSignals {
  cookieSessionEnabled: boolean
  hasCurrentUser: boolean
  serverSessionLoggedIn: boolean
  serverSessionReady: boolean
}

function normalizeRoutePath(path: string) {
  if (path === '/')
    return path
  return path.replace(/\/+$/, '')
}

export function isPublicAuthRoute(path: string) {
  const normalizedPath = normalizeRoutePath(path)
  return PUBLIC_AUTH_ROUTE_EXACT.includes(normalizedPath)
    || PUBLIC_AUTH_ROUTE_PREFIXES.some(route => normalizedPath === route || normalizedPath.startsWith(`${route}/`))
}

export function shouldRestoreAuthOnRoute(path: string, hasRestorableSession: boolean) {
  return hasRestorableSession || !isPublicAuthRoute(path)
}

export function resolveAuthRestorationState(
  signals: AuthRestorationSignals,
): AuthRestorationState {
  if (
    signals.hasCurrentUser
    || signals.serverSessionLoggedIn
  ) {
    return 'restorable'
  }

  if (signals.cookieSessionEnabled && !signals.serverSessionReady)
    return 'pending'

  return 'anonymous'
}

export function getSafeLoginRedirect(value: unknown) {
  if (typeof value !== 'string' || !value.startsWith('/'))
    return '/'

  try {
    const baseUrl = new URL('https://www.yunle.fun')
    const targetUrl = new URL(value, baseUrl)
    if (targetUrl.origin !== baseUrl.origin)
      return '/'

    const targetPath = normalizeRoutePath(targetUrl.pathname)
    if (POST_LOGIN_REDIRECT_BLOCKLIST.includes(targetPath))
      return '/'

    return `${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`
  }
  catch {
    return '/'
  }
}
