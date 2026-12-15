import type { RouteLocationNormalized } from 'vue-router'
import { parseQuery, stringifyQuery } from 'vue-router'

const PUBLIC_AUTH_ROUTE_EXACT = [
  '/',
  '/login',
  '/signup',
  '/auth/github',
  '/auth/callback',
  '/pricing',
  '/explore',
  '/charts/weekly',
  '/scan',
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
]

export type AuthRestorationState = 'anonymous' | 'pending' | 'restorable'

export interface AuthRestorationSignals {
  cookieSessionEnabled: boolean
  hasCurrentUser: boolean
  serverSessionLoggedIn: boolean
  serverSessionReady: boolean
}

export function normalizeRoutePath(path: string) {
  if (path === '/')
    return path
  return path.replace(/\/+$/, '').toLowerCase() || '/'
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

export function firstQueryValue(value: unknown): string | undefined {
  const first = Array.isArray(value) ? value[0] : value
  return typeof first === 'string' ? first : undefined
}

const SITE_ORIGIN = 'https://www.yunle.fun'

export function getSafeLoginRedirect(value: unknown): string {
  const raw = firstQueryValue(value)
  if (!raw?.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\'))
    return '/'

  try {
    const url = new URL(raw, SITE_ORIGIN)
    if (url.origin !== SITE_ORIGIN || url.pathname.startsWith('//')
      || POST_LOGIN_REDIRECT_BLOCKLIST.includes(normalizeRoutePath(url.pathname))) {
      return '/'
    }
    return `${url.pathname}${url.search}${url.hash}`
  }
  catch {
    return '/'
  }
}

function isAccountStatusPath(path: string) {
  return /^\/account-status(?:[/?#]|$)/i.test(path)
}

export function getSafeAccountStatusRedirect(value: unknown) {
  const safe = getSafeLoginRedirect(value)
  return isAccountStatusPath(safe) ? '/' : safe
}

export function splitFragment(path: string) {
  const index = path.indexOf('#')
  return index < 0
    ? { path, hash: '' }
    : { path: path.slice(0, index), hash: path.slice(index) }
}

export function decodeHashForRouter(hash: string) {
  try {
    return decodeURIComponent(hash)
  }
  catch {
    return hash
  }
}

/** Unwrap one legacy status URL. The outermost fragment takes precedence. */
export function resolvePostAuthDestination(value: unknown, hash = ''): string {
  let target = getSafeLoginRedirect(value)
  if (isAccountStatusPath(target)) {
    const wrapper = new URL(target, SITE_ORIGIN)
    target = getSafeAccountStatusRedirect(wrapper.searchParams.get('redirect'))
    hash ||= wrapper.hash
  }
  return hash.startsWith('#') ? splitFragment(target).path + hash : target
}

type AuthRoute = Pick<RouteLocationNormalized, 'path' | 'fullPath' | 'query' | 'hash'>

/** Path and query as Vue Router writes them for an object navigation. */
export function normalizedRouterPath(path: string) {
  const index = path.indexOf('?')
  if (index < 0)
    return path
  const query = stringifyQuery(parseQuery(path.slice(index + 1)))
  return path.slice(0, index) + (query ? `?${query}` : '')
}

export function extractRawRouteHash(route: AuthRoute): string {
  const { path, hash } = splitFragment(route.fullPath)
  if (!hash || typeof window === 'undefined')
    return hash
  const current = window.location
  // Nuxt replaces the initial URL with a route object. Only borrow the
  // browser's original spelling for the same path, query and decoded hash.
  const browserPath = current.pathname + current.search
  if ((browserPath === path || normalizedRouterPath(browserPath) === path)
    && decodeHashForRouter(current.hash) === route.hash) {
    return current.hash
  }
  return hash
}

export function authReturnTarget(route: AuthRoute): string {
  const path = normalizeRoutePath(route.path)
  const redirect = path === '/login' || path === '/signup' || path === '/account-status'
    ? route.query.redirect
    : route.fullPath
  return resolvePostAuthDestination(redirect, extractRawRouteHash(route))
}

/** Fragments stay in the URL hash and the state-bound PKCE flow, never in a query or a path-keyed cache. */
export function authLink(path: '/login' | '/signup' | '/account-status', destination: unknown): string {
  const { path: redirect, hash } = splitFragment(resolvePostAuthDestination(destination))
  if (redirect === '/')
    return path + hash
  return `${path}?redirect=${encodeURIComponent(redirect)}${hash}`
}

/**
 * Vue Router decodes string redirects and replace() before serializing them.
 * Carry the original spelling only on this navigation. History consumes the
 * private field before writing, so cancellation cannot affect another visit.
 */
export function authLocation(destination: string) {
  const { hash } = splitFragment(destination)
  if (!hash)
    return destination
  const url = new URL(destination, SITE_ORIGIN)
  return {
    path: url.pathname,
    query: parseQuery(url.search),
    hash: decodeHashForRouter(hash),
    state: { ylfRawHash: hash },
  }
}

export function authRedirect(path: '/login' | '/account-status', route: AuthRoute) {
  const { path: redirect, hash } = splitFragment(authReturnTarget(route))
  if (!hash)
    return redirect === '/' ? path : { path, query: { redirect } }
  return {
    path,
    ...(redirect !== '/' && { query: { redirect } }),
    hash: decodeHashForRouter(hash),
    // Vue Router carries state through guard redirects. A guard which only
    // sees an already normalized hash must not overwrite the original value.
    state: { ylfRedirectHash: hash },
  }
}
