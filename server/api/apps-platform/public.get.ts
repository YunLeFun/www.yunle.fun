import type { AppRecord } from '~/types/app'

export default defineEventHandler(async (event) => {
  const response = await fetchAppsPlatformCached<{ items: AppRecord[] }>(event, '/v1/apps/public')
  setResponseHeader(event, 'cache-control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=300')
  return response
})
