import { getCookie } from 'h3'

const REFRESH_LEEWAY_MS = 60_000

/**
 * 双层会话 · 取回或透明刷新 OIDC 会话令牌
 *
 * 验 httpOnly cookie：若 accessToken 仍在有效期内直接回传；若临期或已过期，
 * 用 cookie 中封存的 refreshToken 向 auth.yunle.fun 换发新令牌并重封 cookie。
 */
export default defineEventHandler(async (event) => {
  disableSessionResponseCaching(event)

  // CSRF + 限速（见 server/utils/session-security.ts）
  assertSameOrigin(event)
  rateLimit(event, { key: 'session-bootstrap', limit: 60, windowMs: 60_000 })

  const config = useRuntimeConfig(event)
  // 无会话 cookie 时直接 204，避免 getUserSession/h3 useSession 为匿名访客签发空会话 cookie。
  const sessionCookieName = String(config.session?.name || 'ylf_session')
  if (!getCookie(event, sessionCookieName)) {
    setResponseStatus(event, 204)
    return null
  }

  const session = await getUserSession(event)
  const accessToken = session.secure?.accessToken
  const refreshToken = session.secure?.refreshToken
  const expiresAt = session.secure?.expiresAt
    ?? (accessToken ? decodeServerJwtExpMs(accessToken) ?? undefined : undefined)

  if (!accessToken && !refreshToken) {
    setResponseStatus(event, 204)
    return null
  }

  const now = Date.now()
  const needsRefresh = !accessToken || !expiresAt || now >= expiresAt - REFRESH_LEEWAY_MS
  if (!needsRefresh && accessToken) {
    return {
      accessToken,
      expiresAt,
      user: session.user,
      loggedInAt: session.loggedInAt,
    }
  }

  if (!refreshToken) {
    await clearUserSession(event)
    setResponseStatus(event, 204)
    return null
  }

  const authOrigin = String(config.public.authOrigin || 'https://auth.yunle.fun').replace(/\/+$/, '')
  const clientId = String(config.public.authClientId || 'www-web')
  const financeOrigin = String(config.public.financeOrigin || 'https://api.yunle.fun').replace(/\/+$/, '')

  const response = await $fetch.raw<{ access_token?: string, refresh_token?: string, expires_in?: number }>(
    `${authOrigin}/api/auth/oauth2/token`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: clientId,
        resource: financeOrigin,
        refresh_token: refreshToken,
      }).toString(),
      ignoreResponseError: true,
      timeout: 4_000,
      retry: 0,
    },
  ).catch(() => null)

  if (!response) {
    if (accessToken && expiresAt && expiresAt > now) {
      return {
        accessToken,
        expiresAt,
        user: session.user,
        loggedInAt: session.loggedInAt,
      }
    }
    throw createError({ statusCode: 503, statusMessage: 'auth refresh unavailable' })
  }

  if (response.status === 400 || response.status === 401 || response.status === 403) {
    await clearUserSession(event)
    setResponseStatus(event, 204)
    return null
  }

  if (!response.ok || !response._data?.access_token) {
    if (accessToken && expiresAt && expiresAt > now) {
      return {
        accessToken,
        expiresAt,
        user: session.user,
        loggedInAt: session.loggedInAt,
      }
    }
    throw createError({ statusCode: 503, statusMessage: 'auth refresh unavailable' })
  }

  const nextAccessToken = response._data.access_token
  const nextRefreshToken = response._data.refresh_token || refreshToken
  const nextExpiresAt = typeof response._data.expires_in === 'number'
    ? Date.now() + response._data.expires_in * 1000
    : (decodeServerJwtExpMs(nextAccessToken) ?? Date.now() + 3600_000)

  await setUserSession(event, {
    ...session,
    secure: {
      accessToken: nextAccessToken,
      refreshToken: nextRefreshToken,
      expiresAt: nextExpiresAt,
    },
  })

  return {
    accessToken: nextAccessToken,
    expiresAt: nextExpiresAt,
    user: session.user,
    loggedInAt: session.loggedInAt,
  }
})
