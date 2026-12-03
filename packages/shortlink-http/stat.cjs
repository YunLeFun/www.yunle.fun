/** Legacy click reports and SDK-only totals, served by the self-hosted shortlink API. */
'use strict'

const process = require('node:process')

async function requestStats(input, read) {
  const host = String(input?.host ?? input?.domain ?? '').trim().toLowerCase()
  const slug = String(input?.slug || '').trim().toLowerCase()
  if (!host || !slug)
    return read ? { clicks: 0 } : { ok: false, reason: 'missing host/slug' }
  const headers = { 'Content-Type': 'application/json' }
  if (read) {
    const token = process.env.SHORTLINK_STATS_SECRET
    if (!token || token.length < 32)
      throw new Error('Shortlink statistics credential unavailable')
    headers.Authorization = `Bearer ${token}`
  }
  const path = read ? '/v1/shortlinks/clicks' : '/shortlink-stat'
  const response = await fetch(`https://shortlinks-api.yunle.fun${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ host, slug, ...(!read && { ts: Number.isSafeInteger(input.ts) ? input.ts : 0 }) }),
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok)
    throw new Error('Shortlink statistics unavailable')
  const value = await response.json()
  if (read && Number.isSafeInteger(value?.clicks) && value.clicks >= 0)
    return { clicks: value.clicks }
  if (!read && value?.ok === true)
    return value.created === true ? { ok: true, created: true } : { ok: true }
  if (!read && value?.ok === false)
    return { ok: false, ...(value.reason === 'unknown route' && { reason: 'unknown route' }) }
  throw new Error('Invalid shortlink statistics response')
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
}

function json(statusCode, body) {
  return { statusCode, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
}

exports.main = async (event) => {
  const isHttp = !!(event && event.httpMethod)
  if (isHttp && event.httpMethod === 'OPTIONS')
    return { statusCode: 204, headers: CORS_HEADERS, body: '' }

  // 读取入口（仅 SDK，内部调用）：取累计点击
  if (!isHttp && event && event.action === 'getClicks') {
    try {
      return await requestStats(event, true)
    }
    catch {
      console.error('[shortlink-stat] 读取失败')
      return { clicks: 0, error: 'read failed' }
    }
  }

  // 写入入口：HTTP（边缘上报）或 SDK 直传 payload
  let payload = event || {}
  if (isHttp) {
    if (!event.body) {
      payload = {}
    }
    else {
      try {
        payload = JSON.parse(event.body)
      }
      catch {
        return json(400, { error: '请求体不是合法 JSON' })
      }
    }
  }

  try {
    const res = await requestStats(payload, false)
    return isHttp ? json(200, res) : res
  }
  catch {
    console.error('[shortlink-stat] 记录失败')
    // 计数失败不抛错、不让边缘重试
    return isHttp ? json(200, { ok: false }) : { ok: false }
  }
}
