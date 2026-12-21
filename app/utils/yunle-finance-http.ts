import { normalizeHttpBase, withRequestDeadline } from '../../shared/utils/http'
import { rewardRoutes } from '../../shared/utils/reward-routes'

function isAnonymousSession(session: Record<string, unknown> | null | undefined): boolean {
  const user = session?.user
  if (!user || typeof user !== 'object')
    return false
  const record = user as Record<string, unknown>
  if (record.is_anonymous === true)
    return true
  const metadata = record.user_metadata
  return Boolean(metadata && typeof metadata === 'object' && (metadata as Record<string, unknown>).is_anonymous === true)
}

export type FinanceRestMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export interface FinanceRestOptions {
  method?: FinanceRestMethod
  query?: Record<string, string | number | boolean | undefined>
  body?: Record<string, unknown>
  requiresAuth?: boolean
  bearerToken?: string
}

export class FinanceHttpError extends Error {
  code?: string
  httpStatus: number
  data?: unknown

  constructor(message: string, httpStatus: number, code?: string, data?: unknown) {
    super(message)
    this.name = 'FinanceHttpError'
    this.httpStatus = httpStatus
    if (code)
      this.code = code
    if (data !== undefined)
      this.data = data
  }
}

const DEFAULT_HTTP_TIMEOUT_MS = 15_000
const DEFAULT_FINANCE_ORIGIN = 'https://api.yunle.fun'

export function resolveFinanceOrigin(configuredOrigin?: unknown): string {
  const raw = typeof configuredOrigin === 'string' ? configuredOrigin.trim() : ''
  return raw || DEFAULT_FINANCE_ORIGIN
}

export type FinanceHttpFetch = (
  url: string,
  init: {
    method: FinanceRestMethod
    headers: Record<string, string>
    query?: Record<string, string | number | boolean>
    body?: Record<string, unknown>
    ignoreResponseError: true
    signal: AbortSignal
    redirect: 'error'
    credentials: 'omit'
    retry: 0
  },
) => Promise<{ ok: boolean, status: number, _data?: unknown }>

export interface FinanceSessionResult {
  data?: { session?: Record<string, unknown> | null } | null
  error?: { code?: unknown, message?: unknown } | null
}

export interface FinanceTransportDeps {
  origin?: string
  auth?: { getSession?: () => Promise<FinanceSessionResult | null> } | null
  httpFetch?: FinanceHttpFetch
}

export async function callYunleRestTransport<T = unknown>(
  path: string,
  deps: FinanceTransportDeps,
  options: FinanceRestOptions = {},
): Promise<T> {
  const origin = normalizeHttpBase(deps.origin)

  if (!origin || (!options.bearerToken && typeof deps.auth?.getSession !== 'function')) {
    throw new FinanceHttpError('账户服务暂不可用', 503, 'finance_unavailable')
  }

  let token = typeof options.bearerToken === 'string' ? options.bearerToken.trim() : ''
  if (!options.bearerToken) {
    let credentials: FinanceSessionResult | null
    try {
      credentials = await deps.auth!.getSession!()
    }
    catch (err) {
      const msg = err instanceof Error && err.message ? err.message : '会话状态检查失败'
      throw new FinanceHttpError(msg, 503, 'session_check_failed')
    }
    if (credentials?.error) {
      const isSignedOut = credentials.error.code === 'unauthenticated'
        && credentials.error.message === 'credentials not found'
      if (!isSignedOut) {
        const msg = typeof credentials.error.message === 'string' && credentials.error.message
          ? credentials.error.message
          : '会话状态检查失败'
        throw new FinanceHttpError(msg, 503, 'session_check_failed')
      }
    }

    const session = credentials?.data?.session
    token = session && !isAnonymousSession(session) && typeof session.access_token === 'string'
      ? session.access_token.trim()
      : ''
  }

  if (options.requiresAuth === true && !token)
    throw new FinanceHttpError('请先登录', 401, 'unauthorized')

  const method: FinanceRestMethod = options.method ?? 'GET'
  const cleanPath = path.startsWith('/') ? path : `/${path}`
  const filteredQuery: Record<string, string | number | boolean> = {}
  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      if (v !== undefined)
        filteredQuery[k] = v
    }
  }

  const requester: FinanceHttpFetch = deps.httpFetch ?? ($fetch.raw as unknown as FinanceHttpFetch)
  const request = (url: string, timeout: number) => withRequestDeadline(timeout, signal => requester(url, {
    method,
    headers: {
      ...(method !== 'GET' && options.body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(Object.keys(filteredQuery).length ? { query: filteredQuery } : {}),
    ...(method !== 'GET' && options.body !== undefined ? { body: options.body } : {}),
    ignoreResponseError: true,
    retry: 0,
    redirect: 'error',
    credentials: 'omit',
    signal,
  }))
  const route = token && options.requiresAuth && !options.body
    ? rewardRoutes.find(r => r.method === method && r.path === cleanPath)
    : undefined
  const response = await request(origin + cleanPath, route ? 6000 : DEFAULT_HTTP_TIMEOUT_MS).catch((error) => {
    // HTTP errors (including authorization and rate limits) never enter this branch.
    if (!route)
      throw error
    return request(`/api/account/rewards/${route.action}`, 9000)
  })
  if (!response.ok) {
    const errBody = response._data && typeof response._data === 'object'
      ? response._data as { error?: unknown, code?: unknown }
      : null
    const message = typeof errBody?.error === 'string' && errBody.error ? errBody.error : '请求失败'
    const code = typeof errBody?.code === 'string' && errBody.code ? errBody.code : undefined
    throw new FinanceHttpError(message, response.status, code, response._data)
  }
  return response._data as T
}
