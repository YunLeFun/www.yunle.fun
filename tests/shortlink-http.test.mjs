import assert from 'node:assert/strict'
import { once } from 'node:events'
import { it, vi } from 'vitest'
import { createShortlinkHttp } from '../packages/shortlink-http/server.mjs'

it('the public gateway preserves resolver and write-only statistics contracts', async ({ onTestFinished }) => {
  const request = globalThis.fetch
  const calls = []
  const target = { found: true, target: 'https://example.org/', enabled: true, expireAt: 0, redirectType: 302 }
  onTestFinished(() => vi.unstubAllGlobals())
  vi.stubGlobal('fetch', async (url, options) => {
    const body = JSON.parse(options.body)
    calls.push([new URL(url).pathname, body])
    if (body.slug === 'offline')
      return Response.json({}, { status: 503 })
    return Response.json(url.endsWith('/shortlink-stat') ? { ok: true, created: true } : target)
  })
  const server = createShortlinkHttp(['*.yunle.fun'])
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  onTestFinished(() => new Promise(resolve => server.close(resolve)))
  const get = (path, options) => request(`http://127.0.0.1:${server.address().port}/${path}`, options)
  const known = 'https://u.yunle.fun'
  const result = await get('shortlink-resolve/legacy?slug=One&host=Example.org', { method: 'POST', body: '{"slug":"two"}', headers: { origin: known } })
  assert.deepEqual(await result.json(), target)
  assert.equal(result.headers.get('access-control-allow-origin'), known)
  assert.deepEqual(calls.pop(), ['/shortlink-resolve', { host: 'example.org', slug: 'one' }])
  const preflight = await get('shortlink-stat', { method: 'OPTIONS', headers: { 'origin': known, 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' } })
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('access-control-allow-methods'), 'POST')
  assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true')
  const invalid = await get('shortlink-stat', { method: 'POST', body: '{', headers: { origin: 'https://example.org' } })
  assert.equal(invalid.status, 400)
  assert.equal(invalid.headers.get('access-control-allow-origin'), '*')
  assert.equal(invalid.headers.get('access-control-allow-credentials'), null)
  assert.equal((await get('v1/shortlinks/clicks')).status, 404)
  assert.equal((await get('shortlink-stat-other')).status, 404)
  assert.deepEqual(await (await get('shortlink-stat', { method: 'PUT' })).json(), { ok: false, reason: 'missing host/slug' })
  assert.equal(calls.length, 0)
  const counted = await get('shortlink-stat/events', { method: 'POST', body: JSON.stringify({ action: 'getClicks', domain: 'U.yunle.fun', slug: 'One', ts: 123 }) })
  assert.deepEqual(await counted.json(), { ok: true, created: true })
  assert.deepEqual(calls.splice(0), [['/shortlink-stat', { host: 'u.yunle.fun', slug: 'one', ts: 123 }]])
  const failed = await get('shortlink-stat', { method: 'POST', body: '{"host":"u.yunle.fun","slug":"offline"}' })
  assert.equal(failed.status, 200)
  assert.deepEqual(await failed.json(), { ok: false })
  assert.equal((await get('shortlink-resolve?host=u.yunle.fun&slug=offline')).status, 500)
  assert.equal(calls.length, 2)
})
