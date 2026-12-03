import type { FinanceCallOptions } from '~/utils/yunle-finance-http'
import { callYunleFinanceTransport, resolveFinanceOrigin } from '~/utils/yunle-finance-http'

/**
 * 统一调用广州 finance-api（根据运行时租户与配置决定 HTTP/Bearer 或 SDK）。
 */
export function useYunleFinance() {
  const { app, auth } = useCloudbase()
  const config = useRuntimeConfig()
  const origin = resolveFinanceOrigin(config.public.financeOrigin, config.public.cloudbaseEnvId)

  return async function callFinance<T = unknown>(
    data: Record<string, unknown>,
    options: FinanceCallOptions = {},
  ): Promise<T> {
    return callYunleFinanceTransport<T>(data, { origin, app, auth }, options)
  }
}
