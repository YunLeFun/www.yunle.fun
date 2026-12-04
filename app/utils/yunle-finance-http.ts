import { isAnonymousSession } from '@yunlefun/sso'

export type FinanceFunctionName = 'account-api' | 'wxpay-order'

export interface FinanceCallOptions {
  functionName?: FinanceFunctionName
  requiresAuth?: boolean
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
const PROD_CLOUDBASE_ENV_ID = 'yunlefun-8g7ybcxc7345c490'
const DEFAULT_FINANCE_ORIGIN = 'https://api.yunle.fun'
const DISABLED_ORIGIN_VALUES = new Set(['sdk', 'disabled', 'off', 'false'])

export function resolveFinanceOrigin(configuredOrigin: unknown, cloudbaseEnvId: unknown): string {
  const raw = typeof configuredOrigin === 'string' ? configuredOrigin.trim() : ''
  if (raw)
    return DISABLED_ORIGIN_VALUES.has(raw.toLowerCase()) ? '' : raw
  return cloudbaseEnvId === PROD_CLOUDBASE_ENV_ID ? DEFAULT_FINANCE_ORIGIN : ''
}

export type FinanceHttpFetch = (
  url: string,
  init: {
    method: 'POST'
    headers: Record<string, string>
    body: Record<string, unknown>
    ignoreResponseError: true
    timeout: number
    retry: 0
  },
) => Promise<{ ok: boolean, status: number, _data?: unknown }>

export interface FinanceSessionResult {
  data?: { session?: Record<string, unknown> | null } | null
  error?: { code?: unknown, message?: unknown } | null
}

export interface FinanceTransportDeps {
  origin?: string
  app?: { callFunction: (opts: { name: string, data: Record<string, unknown> }) => Promise<{ result?: unknown }> } | null
  auth?: { getSession?: () => Promise<FinanceSessionResult | null> } | null
  httpFetch?: FinanceHttpFetch
}

function normalizeOrigin(origin?: string): string {
  const clean = typeof origin === 'string' ? origin.trim() : ''
  return clean.replace(/\/+$/, '')
}

export async function callYunleFinanceTransport<T = unknown>(
  data: Record<string, unknown>,
  deps: FinanceTransportDeps,
  options: FinanceCallOptions = {},
): Promise<T> {
  const fnName: FinanceFunctionName = options.functionName ?? 'account-api'
  const requiresAuth = options.requiresAuth === true
  const origin = normalizeOrigin(deps.origin)

  if (!origin || typeof deps.auth?.getSession !== 'function') {
    if (!deps.app)
      throw new Error('账户服务暂不可用')
    const res = await deps.app.callFunction({ name: fnName, data })
    return res.result as T
  }

  let credentials: FinanceSessionResult | null
  try {
    credentials = await deps.auth.getSession()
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
  const token = session && !isAnonymousSession(session as Parameters<typeof isAnonymousSession>[0]) && typeof session.access_token === 'string'
    ? session.access_token.trim()
    : ''

  if (requiresAuth && !token)
    throw new FinanceHttpError('请先登录', 401, 'unauthorized')

  const requester: FinanceHttpFetch = deps.httpFetch
    ?? ((url, init) => ($fetch.raw as unknown as FinanceHttpFetch)(url, init))
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  }
  const response = await requester(`${origin}/${fnName}`, {
    method: 'POST',
    headers,
    body: data,
    ignoreResponseError: true,
    timeout: DEFAULT_HTTP_TIMEOUT_MS,
    retry: 0,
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
