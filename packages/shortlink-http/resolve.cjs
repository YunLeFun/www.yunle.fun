/** Legacy SDK and HTTP entry points for the self-hosted shortlink resolver. */
'use strict'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
}

/** 按 (host, slug) 解析；命中返回原始字段，未命中返回 { found: false }。 */
async function resolve({ host, slug }) {
  const domain = String(host || '').trim().toLowerCase()
  const key = String(slug || '').trim().toLowerCase()
  if (!domain || !key)
    return { found: false }

  const response = await fetch('https://shortlinks-api.yunle.fun/shortlink-resolve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ host: domain, slug: key }),
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok)
    throw new Error('Shortlink resolver unavailable')
  const value = await response.json()
  if (value?.found === false)
    return { found: false }
  if (value?.found !== true || typeof value.target !== 'string' || typeof value.enabled !== 'boolean'
    || !Number.isFinite(value.expireAt) || ![301, 302].includes(value.redirectType)) {
    throw new Error('Invalid shortlink response')
  }
  return { found: true, target: value.target, enabled: value.enabled, expireAt: value.expireAt, redirectType: value.redirectType }
}

exports.main = async (event) => {
  const isHttp = !!(event && event.httpMethod)
  if (isHttp && event.httpMethod === 'OPTIONS')
    return { statusCode: 204, headers: CORS_HEADERS, body: '' }

  // 入参：HTTP 支持 query(?host=&slug=) 或 JSON body；SDK 直接取 event
  let input = event || {}
  if (isHttp) {
    const q = event.queryStringParameters || {}
    let body = {}
    if (event.body) {
      try {
        body = JSON.parse(event.body)
      }
      catch {
        return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: '请求体不是合法 JSON' }) }
      }
    }
    input = { host: q.host ?? body.host, slug: q.slug ?? body.slug }
  }

  try {
    const result = await resolve(input)
    return isHttp
      ? { statusCode: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify(result) }
      : result
  }
  catch (err) {
    console.error('[shortlink-resolve] 解析失败')
    if (isHttp)
      return { statusCode: 500, headers: CORS_HEADERS, body: JSON.stringify({ error: 'resolve failed' }) }
    throw err
  }
}
