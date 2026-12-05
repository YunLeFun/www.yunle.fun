import type { AppRecord } from '~/types/app'

const LOGIN_PATTERN = /^[\w.-]{1,64}$/

export default defineEventHandler(async (event) => {
  const value = getQuery(event).login
  const login = (Array.isArray(value) ? value[0] : value)?.toString().trim() || ''
  if (!LOGIN_PATTERN.test(login))
    throw createError({ statusCode: 400, message: '用户标识无效' })

  const response = await fetchAppsPlatform<{ ownerLogin: string, items: AppRecord[] }>(
    event,
    `/v1/markets/personal/${encodeURIComponent(login)}`,
  )

  setResponseHeader(event, 'cache-control', 'no-store')
  return response
})
