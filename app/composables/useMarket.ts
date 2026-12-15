import { resolveFinanceOrigin } from '~/utils/yunle-finance-http'

interface Options {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT'
  body?: Record<string, unknown> | FormData
  version?: string
  anonymous?: boolean
}

export function useMarket() {
  const send = useRequestFetch()
  const auth = useYunleAuthClient()
  const origin = resolveFinanceOrigin(useRuntimeConfig().public.financeOrigin).replace(/\/+$/, '')
  return async function request<T>(path: string, options: Options = {}) {
    if (import.meta.server)
      throw new Error('请在浏览器中操作。')
    const headers: Record<string, string> = {}
    if (!options.anonymous) {
      const { data } = await auth.getSession()
      const token = data?.session?.access_token
      if (!token)
        throw new Error('登录已过期，请重新登录')
      headers.Authorization = `Bearer ${token}`
    }
    if (options.version)
      headers['If-Match'] = `"${options.version}"`
    return send<T>(`${origin}/v1/${path}`, {
      method: options.method || (options.body ? 'POST' : 'GET'),
      body: options.body,
      headers,
      retry: 0,
      timeout: 15000,
    })
  }
}

export function useMarketAction() {
  const busy = ref(false)
  const error = ref('')
  const notice = ref('')
  async function run(action: () => Promise<void>, success = '') {
    if (busy.value)
      return
    busy.value = true
    error.value = notice.value = ''
    try {
      await action()
      if (success)
        notice.value = success
    }
    catch (err) {
      const e = err as { status?: number, data?: { message?: string } }
      error.value = e.status === 412
        ? '内容已在其他设备更新，请刷新后再编辑。'
        : e.status && e.status < 500 && typeof e.data?.message === 'string'
          ? e.data.message
          : err instanceof Error && err.constructor === Error ? err.message : '暂时无法完成操作，请稍后重试。'
    }
    finally {
      busy.value = false
    }
  }
  return { busy, error, notice, run }
}
