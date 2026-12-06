import type { FinanceRestOptions } from '~/utils/yunle-finance-http'
import { callYunleRestTransport, resolveFinanceOrigin } from '~/utils/yunle-finance-http'

/**
 * 统一调用广州 api.yunle.fun 规范 REST v1 端点（HTTP/Bearer 直连）。
 */
export function useYunleRest() {
  const auth = useYunleAuthClient()
  const config = useRuntimeConfig()
  const origin = resolveFinanceOrigin(config.public.financeOrigin)

  return async function callRest<T = unknown>(
    path: string,
    options: FinanceRestOptions = {},
  ): Promise<T> {
    return callYunleRestTransport<T>(path, { origin, auth }, options)
  }
}
