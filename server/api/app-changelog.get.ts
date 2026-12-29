import type { H3Event } from 'h3'
import type { AppChangelogResponse } from '../../shared/utils/app-changelog'
import { createError, defineEventHandler, getQuery, setResponseHeader } from 'h3'
import { getAppChangelogSource } from '../../shared/utils/app-changelog'
import { loadAppChangelog } from '../utils/app-changelog-cache'

export default defineEventHandler(async (event): Promise<AppChangelogResponse> => {
  const query = getQuery(event)
  const source = getAppChangelogSource(String(query.slug ?? ''))
  if (!source)
    throw createError({ statusCode: 404, statusMessage: 'App changelog not found' })

  const page = query.page ?? '1'
  if (typeof page !== 'string' || !/^[1-9]\d{0,3}$/.test(page))
    throw createError({ statusCode: 400, statusMessage: 'Invalid changelog page' })

  const { waitUntil } = event as H3Event & { waitUntil?: (promise: Promise<unknown>) => void }
  const mode = query.mode === 'preview' || query.mode === 'wait' ? query.mode : undefined
  const result = await loadAppChangelog(useStorage(), source, { mode, page: Number(page), waitUntil })
  setResponseHeader(event, 'cache-control', !result.entries.length || result.stale || result.degraded
    ? 'no-store'
    : 'public, max-age=30, s-maxage=60')
  return result
})
