import type { AppRecord } from '~/types/app'

const APP_KEY_PATTERN = /^[\w.-]{1,128}$/

export default defineEventHandler(async (event) => {
  const key = getRouterParam(event, 'key')?.trim() || ''
  if (!APP_KEY_PATTERN.test(key))
    throw createError({ statusCode: 400, message: '应用标识无效' })

  const response = await fetchAppsPlatformCached<{ app: AppRecord }>(
    event,
    `/v1/apps/public/${encodeURIComponent(key)}`,
  )
  setResponseHeader(event, 'cache-control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=300')
  return response
})
