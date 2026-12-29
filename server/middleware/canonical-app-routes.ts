import { defineEventHandler, sendRedirect } from 'h3'
import { extractRawSearch, resolveLegacyAppRedirect } from '../../shared/utils/app-routing'

export default defineEventHandler((event) => {
  const method = event.method?.toUpperCase()
  if (method !== 'GET' && method !== 'HEAD')
    return

  const rawUrl = event.node.req.url || '/'
  const queryIndex = rawUrl.indexOf('?')
  const hashIndex = rawUrl.indexOf('#')
  const cutoff = queryIndex >= 0 && hashIndex >= 0
    ? Math.min(queryIndex, hashIndex)
    : Math.max(queryIndex, hashIndex)
  const pathname = cutoff >= 0 ? rawUrl.slice(0, cutoff) : rawUrl

  const decision = resolveLegacyAppRedirect(pathname)
  if (!decision)
    return

  const search = extractRawSearch(rawUrl)
  return sendRedirect(event, `${decision.to}${search}`, decision.statusCode)
})
