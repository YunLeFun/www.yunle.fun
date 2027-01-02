import type { AppRecord } from '~/types/app'

const APP_SLUG_PATTERN = /^[\w.-]{1,128}$/

export default defineEventHandler(async (event) => {
  disableSessionResponseCaching(event)
  const slug = getRouterParam(event, 'slug')?.trim() || ''
  if (!APP_SLUG_PATTERN.test(slug) || slug === '.' || slug === '..')
    throw createError({ statusCode: 400, message: '应用标识无效' })

  const accessToken = await requireAppsPlatformAccessToken(event)
  return fetchAppsPlatform<{ app: AppRecord }>(
    event,
    `/v1/apps/mine/${encodeURIComponent(slug)}`,
    accessToken,
  )
})
