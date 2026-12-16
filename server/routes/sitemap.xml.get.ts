import type { AppRecord } from '~/types/app'

export default defineEventHandler(async (event) => {
  const { public: { siteUrl } } = useRuntimeConfig(event)
  const catalog = await fetchAppsPlatformCached<{ items: AppRecord[] }>(event, '/v1/apps/public')
    .catch(() => null)
  setResponseHeader(event, 'content-type', 'application/xml; charset=utf-8')
  setResponseHeader(event, 'cache-control', catalog ? 'public, max-age=300' : 'no-store')
  return renderSitemap(siteUrl, catalog?.items ?? [])
})
