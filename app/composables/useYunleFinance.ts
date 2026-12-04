import type { FinanceCallOptions } from '~/utils/yunle-finance-http'
import { callYunleFinanceTransport, resolveFinanceOrigin } from '~/utils/yunle-finance-http'

/**
 * 统一调用广州 finance-api（HTTP/Bearer 直连）。
 */
export function useYunleFinance() {
  const auth = useYunleAuthClient()
  const config = useRuntimeConfig()
  const origin = resolveFinanceOrigin(config.public.financeOrigin)

  return async function callFinance<T = unknown>(
    data: Record<string, unknown>,
    options: FinanceCallOptions = {},
  ): Promise<T> {
    return callYunleFinanceTransport<T>(data, { origin, auth }, options)
  }
}
