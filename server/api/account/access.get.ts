import { sanitizeAccountAccessPayload } from '../../../shared/utils/account-access'
import { publicPlatformErrorData } from '../../utils/apps-platform'

const SANITIZED_CLIENT_MESSAGES: Record<number, string> = {
  401: '请先登录',
  403: '无权访问账号状态',
  404: '账号状态记录不存在',
  429: '请求过于频繁，请稍后再试',
  503: '账号状态服务未配置',
}

export default defineEventHandler(async (event) => {
  disableSessionResponseCaching(event)
  setResponseHeader(event, 'x-account-access-proxy', '1')
  let raw: unknown
  try {
    const accessToken = await requireAppsPlatformAccessToken(event)
    raw = await fetchAppsPlatform<unknown>(event, '/v1/account/access', accessToken)
  }
  catch (error) {
    const statusCode = (error as { statusCode?: unknown } | null)?.statusCode
    if (typeof statusCode === 'number' && SANITIZED_CLIENT_MESSAGES[statusCode]) {
      const data = publicPlatformErrorData(error, statusCode, true)
      throw createError({ statusCode, message: SANITIZED_CLIENT_MESSAGES[statusCode], ...(data && { data }) })
    }
    throw createError({ statusCode: 502, message: '账号状态服务暂时不可用' })
  }
  const sanitized = sanitizeAccountAccessPayload(raw)
  if (!sanitized)
    throw createError({ statusCode: 502, message: '账号状态服务暂时不可用' })
  return sanitized
})
