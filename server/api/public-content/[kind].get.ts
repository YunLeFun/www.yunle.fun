import type { H3Event } from 'h3'
import type { ContentKind, PublishedContent } from '~~/shared/public-content'
import { defaultDownloads, parseKind, validatePublished } from '~~/shared/public-content'
import { fetchPublicContentCached } from '../../utils/public-content-cache'

function isUpstreamNotFound(error: unknown): boolean {
  if (!error || typeof error !== 'object')
    return false
  const candidate = error as { statusCode?: unknown, status?: unknown, response?: { status?: unknown } }
  return candidate.statusCode === 404
    || candidate.status === 404
    || candidate.response?.status === 404
}

function createUnpublishedContent(kind: ContentKind): PublishedContent {
  return {
    schemaVersion: 1,
    kind,
    releaseId: 'unpublished',
    publishedAt: '1970-01-01T00:00:00.000Z',
    content: kind === 'downloads' ? defaultDownloads : { items: [] },
  }
}

function respondPublished(event: H3Event, result: PublishedContent): PublishedContent | null {
  const etag = `"${result.releaseId}"`
  setResponseHeader(event, 'ETag', etag)
  setResponseHeader(event, 'Cache-Control', 'public, max-age=0, s-maxage=30, must-revalidate')
  if (getHeader(event, 'if-none-match') === etag) {
    setResponseStatus(event, 304)
    return null
  }
  return result
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  let kind
  try {
    kind = parseKind(getRouterParam(event, 'kind'))
  }
  catch {
    throw createError({ statusCode: 404, message: '未知内容类型' })
  }
  const base = useRuntimeConfig(event).publicContentApiUrl.replace(/\/$/, '')
  if (!base)
    throw createError({ statusCode: 503, message: '公共内容服务尚未配置' })
  const upstreamUrl = `${base}/${kind}`
  try {
    const result = await fetchPublicContentCached(event, upstreamUrl, async () => {
      try {
        return validatePublished(await $fetch(upstreamUrl, { timeout: 2500, retry: 0, redirect: 'manual' }), kind)
      }
      catch (error) {
        if (isUpstreamNotFound(error))
          return createUnpublishedContent(kind)
        throw error
      }
    })
    return respondPublished(event, result)
  }
  catch {
    const query = typeof getQuery === 'function' ? getQuery(event) : undefined
    if (kind === 'announcements' && query?.optional === '1') {
      setResponseStatus(event, 204)
      return null
    }
    throw createError({ statusCode: 503, message: '公共内容暂时不可用' })
  }
})
