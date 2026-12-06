import type { AppRecord } from '~/types/app'
import { getHeader } from 'h3'

export default defineEventHandler(async (event) => {
  disableSessionResponseCaching(event)
  assertSameOrigin(event)
  const accessToken = await requireAppsPlatformAccessToken(event)
  const id = getRouterParam(event, 'id') || ''
  if (!/^[\w.-]{1,128}$/.test(id))
    throw createError({ statusCode: 400, message: '应用标识无效' })

  let ifMatch = getHeader(event, 'if-match')?.trim()
  if (!ifMatch) {
    const mine = await fetchAppsPlatform<{ items: AppRecord[] }>(event, '/v1/apps/mine', accessToken)
    const owned = mine.items.find(app => app._id === id)
    if (owned?.writeVersion)
      ifMatch = `"${owned.writeVersion}"`
  }

  return fetchAppsPlatform(
    event,
    `/v1/apps/${encodeURIComponent(id)}`,
    accessToken,
    'DELETE',
    ifMatch ? { 'If-Match': ifMatch } : undefined,
  )
})
