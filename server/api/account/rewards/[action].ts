import { isFailureEnvelope, normalizeHttpBase, withRequestDeadline } from '../../../../shared/utils/http'
import { rewardRoutes } from '../../../../shared/utils/reward-routes'

export default defineEventHandler(async (event) => {
  disableSessionResponseCaching(event)
  const route = rewardRoutes.find(r => r.action === getRouterParam(event, 'action') && r.method === event.method)
  if (!route)
    throw createError({ statusCode: 404 })
  const base = normalizeHttpBase(useRuntimeConfig(event).public.financeOrigin)
  if (!base)
    throw createError({ statusCode: 503 })
  const authorization = getHeader(event, 'authorization')
  if (!authorization || !/^Bearer [\w.~/+-]+=*$/i.test(authorization))
    throw createError({ statusCode: 401 })

  const { skip = '0', limit = '20' } = getQuery(event)
  if (route.action === 'rewards' && (typeof skip !== 'string' || !/^\d{1,9}$/.test(skip)
    || typeof limit !== 'string' || !/^(?:[1-9]\d?|100)$/.test(limit))) {
    throw createError({ statusCode: 400 })
  }

  const response = await withRequestDeadline(7500, signal => $fetch.raw<Record<string, unknown> | string>(base + route.path, {
    method: route.method,
    headers: { authorization },
    query: route.action === 'rewards' ? { skip, limit } : route.action === 'balance' ? undefined : { restrictionResponse: 'v1' },
    credentials: 'omit',
    redirect: 'error',
    retry: 0,
    ignoreResponseError: true,
    signal,
  })).catch(() => { throw createError({ statusCode: 502 }) })

  const data = response._data
  if ((response.ok || response.status === 403) && typeof data === 'object' && data?.code === 'synthetic_action_forbidden')
    return { ok: false, code: 'synthetic_action_forbidden' }
  if (!response.ok)
    throw createError({ statusCode: [400, 401, 403, 404, 429].includes(response.status) ? response.status : 502 })
  if (data == null || data === '')
    throw createError({ statusCode: 404 })
  if (typeof data !== 'object' || Array.isArray(data) || isFailureEnvelope(data))
    throw createError({ statusCode: 502 })
  return data
})
