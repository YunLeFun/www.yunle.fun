import { sendRedirect } from 'h3'
import { extractRawSearch, resolveLegacyAppRedirect } from '../../../shared/utils/app-routing'

export default defineEventHandler((event) => {
  const rawSlug = getRouterParam(event, 'slug') ?? ''
  const decision = resolveLegacyAppRedirect(`/app/${rawSlug}`) ?? { to: '/explore', statusCode: 301 }
  const search = extractRawSearch(event.node.req.url || '')
  return sendRedirect(event, `${decision.to}${search}`, decision.statusCode)
})
