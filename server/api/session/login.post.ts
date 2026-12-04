/**
 * 双层会话 · 种 cookie
 *
 * 客户端完成 YunLeFun ID OIDC 登录后，把 accessToken 交给服务端向
 * `auth.yunle.fun/api/auth/oauth2/userinfo` 校验并取 uid，再封 sealed httpOnly cookie。
 */
export default defineEventHandler(async (event) => {
  disableSessionResponseCaching(event)

  // CSRF + 限速（见 server/utils/session-security.ts）
  assertSameOrigin(event)
  rateLimit(event, { key: 'session-login', limit: 20, windowMs: 60_000 })

  const body = await readBody<{ accessToken?: string, refreshToken?: string, expiresAt?: number }>(event)
  const accessToken = body?.accessToken?.trim()
  const refreshToken = body?.refreshToken?.trim()
  if (!accessToken || !refreshToken)
    throw createError({ statusCode: 400, statusMessage: 'missing tokens' })

  const authOrigin = String(useRuntimeConfig(event).public.authOrigin || 'https://auth.yunle.fun').replace(/\/+$/, '')
  const profile = await $fetch<Record<string, unknown>>(
    `${authOrigin}/api/auth/oauth2/userinfo`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  ).catch(() => null)

  const uid = typeof profile?.sub === 'string' ? profile.sub.trim() : ''
  if (!uid)
    throw createError({ statusCode: 401, statusMessage: 'invalid auth session' })

  const sessionUser = {
    uid,
    name: typeof profile?.name === 'string' ? profile.name : undefined,
  }
  const now = Date.now()
  const bodyExpiresAt = typeof body?.expiresAt === 'number' && body.expiresAt > now && body.expiresAt <= now + 86_400_000
    ? body.expiresAt
    : undefined
  const expiresAt = decodeServerJwtExpMs(accessToken) ?? bodyExpiresAt ?? (now + 3600_000)

  await setUserSession(event, {
    user: sessionUser,
    loggedInAt: now,
    secure: { accessToken, refreshToken, expiresAt },
  })
  return { ok: true, user: sessionUser, loggedInAt: now }
})
