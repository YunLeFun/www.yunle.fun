/**
 * 双层会话客户端编排（见 docs/cookie-session-migration.md）。
 *
 * 串起「自有 httpOnly cookie 会话」与「CloudBase SDK 会话」两层：
 * - setServerSession：CloudBase 登录成功后，把原始 access/refresh token 封进 httpOnly cookie
 * - bootstrapFromCookie：启动时凭 cookie 取回原始 token，并用 auth.setSession 恢复同一 CloudBase 会话
 * - clearServerSession：登出清 cookie
 *
 * 全部容错：服务端会话端点不可用（如 SSR 运行时未托管）时不抛错，调用方回退到既有登录态。
 */
const SESSION_SYNC_TIMEOUT_MS = 5_000
// 须高于 bootstrap 服务端 4s 上游刷新超时，避免上游已轮换 refreshToken 但客户端提前 abort 丢掉新 Set-Cookie。
const SESSION_BOOTSTRAP_TIMEOUT_MS = 8_000

interface BootstrapPayload {
  accessToken?: string
  expiresAt?: number
  user?: { uid?: string, name?: string }
  loggedInAt?: number
}

function withSessionTimeout<T>(
  label: string,
  request: (options: { signal: AbortSignal, timeout: number }) => Promise<T>,
  timeoutMs = SESSION_SYNC_TIMEOUT_MS,
): Promise<T> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new Error(`[session] ${label} timed out after ${timeoutMs}ms`))
    }, timeoutMs)
  })
  const requestPromise = request({
    timeout: timeoutMs,
    signal: controller.signal,
  })
  return Promise.race([requestPromise, timeoutPromise]).finally(() => {
    if (timer !== undefined)
      clearTimeout(timer)
  })
}

export function useServerSession() {
  const auth = useYunleAuthClient()
  const nuxtApp = useNuxtApp()
  const config = useRuntimeConfig()
  const serverSession = (!import.meta.server && config.public.cookieSession)
    ? useUserSession()
    : null

  function getSessionEpoch(): number {
    return (nuxtApp._serverSessionEpoch as number | undefined) ?? 0
  }

  function enqueueCookieMutation<T>(task: () => Promise<T>): Promise<T> {
    const previous = (nuxtApp._serverSessionQueue as Promise<unknown> | undefined) ?? Promise.resolve()
    const next = previous.catch(() => {}).then(task)
    nuxtApp._serverSessionQueue = next
    return next
  }

  async function sealCurrentSession(enqueuedEpoch: number): Promise<boolean> {
    if (getSessionEpoch() !== enqueuedEpoch)
      return false
    const { data } = await auth.getSession()
    if (getSessionEpoch() !== enqueuedEpoch)
      return false
    const accessToken = data?.session?.access_token
    const refreshToken = data?.session?.refresh_token
    const expiresAt = data?.session?.expires_at
    if (!accessToken)
      return false
    if (nuxtApp._serverSessionLastSealedAccessToken === accessToken)
      return true
    // bootstrap / 刷新后的会话不再持有内存 refreshToken，本身已由服务端 httpOnly cookie 封签。
    if (!refreshToken)
      return false
    const res = await withSessionTimeout('/api/session/login', opts =>
      $fetch<{ ok?: boolean, user?: { uid: string, name?: string }, loggedInAt?: number }>(
        '/api/session/login',
        { method: 'POST', body: { accessToken, refreshToken, expiresAt }, ...opts },
      ))
    // 若封签期间已触发 clearServerSession / 登出，丢弃过期响应避免回填登录态
    if (getSessionEpoch() !== enqueuedEpoch)
      return false
    nuxtApp._serverSessionLastSealedAccessToken = accessToken
    // 封签入 httpOnly cookie 后立即清空内存中的长期 refreshToken，降低 XSS 暴露面。
    auth.setSession({
      accessToken,
      refreshToken: '',
      expiresAt,
      userId: res?.user?.uid,
    })
    if (serverSession && res?.user?.uid) {
      serverSession.session.value = {
        ...serverSession.session.value,
        user: res.user,
        loggedInAt: res.loggedInAt,
      }
    }
    return true
  }

  /** 登录成功后封原始令牌到 cookie。所有封签与清理按 FIFO 串行，防止乱序覆盖或漏删。 */
  async function setServerSession(): Promise<boolean> {
    if (import.meta.server)
      return false
    const enqueuedEpoch = getSessionEpoch()
    return await enqueueCookieMutation(async () => {
      try {
        return await sealCurrentSession(enqueuedEpoch)
      }
      catch (e) {
        console.warn('[session] setServerSession 失败（回退既有登录态）:', e)
        return false
      }
    })
  }

  /**
   * 启动：凭 httpOnly cookie 取回短期 accessToken（refreshToken 仅留服务端 cookie）。
   * 无 cookie（bootstrap 返回 204）时静默返回 false。
   */
  async function bootstrapFromCookie(): Promise<boolean> {
    if (import.meta.server)
      return false
    const inflight = nuxtApp._serverSessionBootstrapInflight as Promise<boolean> | undefined
    if (inflight)
      return inflight

    const run = (async () => {
      const startEpoch = getSessionEpoch()
      try {
        const win = typeof window !== 'undefined'
          ? window as Window & { __YLF_BOOTSTRAP_PROMISE__?: Promise<BootstrapPayload | null> }
          : undefined
        const earlyPromise = win?.__YLF_BOOTSTRAP_PROMISE__
        if (earlyPromise && win)
          delete win.__YLF_BOOTSTRAP_PROMISE__

        let earlyTimer: ReturnType<typeof setTimeout> | undefined
        const res = earlyPromise
          ? await Promise.race([
              earlyPromise,
              new Promise<never>((_, reject) => {
                earlyTimer = setTimeout(
                  () => reject(new Error(`[session] /api/session/bootstrap timed out after ${SESSION_BOOTSTRAP_TIMEOUT_MS}ms`)),
                  SESSION_BOOTSTRAP_TIMEOUT_MS,
                )
              }),
            ]).finally(() => {
              if (earlyTimer !== undefined)
                clearTimeout(earlyTimer)
            })
          : await withSessionTimeout('/api/session/bootstrap', opts =>
              $fetch<BootstrapPayload>('/api/session/bootstrap', { method: 'POST', ...opts }), SESSION_BOOTSTRAP_TIMEOUT_MS)
        if (getSessionEpoch() !== startEpoch || !res?.accessToken)
          return false
        auth.setSession({
          accessToken: res.accessToken,
          refreshToken: '',
          expiresAt: res.expiresAt,
          userId: res.user?.uid,
        })
        nuxtApp._serverSessionLastSealedAccessToken = res.accessToken
        if (serverSession && res.user?.uid) {
          serverSession.session.value = {
            ...serverSession.session.value,
            user: { uid: res.user.uid, name: res.user.name },
            loggedInAt: res.loggedInAt,
          }
        }
        return getSessionEpoch() === startEpoch
      }
      catch {
        return false
      }
      finally {
        if (getSessionEpoch() === startEpoch)
          useState<boolean>('nuxt-auth-ready', () => false).value = true
      }
    })().finally(() => {
      if (nuxtApp._serverSessionBootstrapInflight === run)
        nuxtApp._serverSessionBootstrapInflight = undefined
    })
    nuxtApp._serverSessionBootstrapInflight = run
    return await run
  }

  /** 登出清 cookie 并同步清理前端 serverSession 缓存态（CloudBase signOut 由调用方另行处理）。 */
  async function clearServerSession(): Promise<void> {
    if (import.meta.server)
      return
    nuxtApp._serverSessionEpoch = getSessionEpoch() + 1
    nuxtApp._serverSessionLastSealedAccessToken = undefined
    if (serverSession)
      serverSession.session.value = null
    // 纳入统一 FIFO 队列：等待在途封签结束后再发 logout，同时确保后续新登录在 logout 完成后再封 cookie
    await enqueueCookieMutation(async () => {
      try {
        await withSessionTimeout('/api/session/logout', opts =>
          $fetch<{ ok?: boolean }>('/api/session/logout', { method: 'POST', ...opts }))
      }
      catch {}
    })
  }

  return { setServerSession, bootstrapFromCookie, clearServerSession }
}
