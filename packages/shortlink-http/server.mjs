import { Buffer } from 'node:buffer'
import { createServer } from 'node:http'
import process from 'node:process'
import resolver from '../../cloudfunctions/shortlink-resolve/index.js'
import statistics from '../../cloudfunctions/shortlink-stat/index.js'

const handlers = new Map([['shortlink-resolve', resolver.main], ['shortlink-stat', statistics.main]])

function trustedOrigin(origin, domains) {
  if (!origin)
    return false
  try {
    const url = new URL(origin)
    return ['http:', 'https:'].includes(url.protocol) && url.origin === origin
      && domains.some(domain => domain.startsWith('*.') ? url.host.endsWith(domain.slice(1)) : url.host === domain)
  }
  catch { return false }
}

function responseHeaders(req, headers, domains) {
  const preflight = req.method === 'OPTIONS'
  const output = { ...headers, 'Cache-Control': 'no-store', 'Vary': preflight ? 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers' : 'Origin' }
  if (trustedOrigin(req.headers.origin, domains)) {
    output['Access-Control-Allow-Origin'] = req.headers.origin
    output['Access-Control-Allow-Credentials'] = 'true'
    if (preflight) {
      delete output['Access-Control-Allow-Methods']
      delete output['Access-Control-Allow-Headers']
      if (req.headers['access-control-request-method'])
        output['Access-Control-Allow-Methods'] = req.headers['access-control-request-method']
      if (req.headers['access-control-request-headers'])
        output['Access-Control-Allow-Headers'] = req.headers['access-control-request-headers']
    }
    else {
      output['Access-Control-Max-Age'] = '-1'
    }
  }
  return output
}

export function createShortlinkHttp(domains = []) {
  return createServer({ requestTimeout: 15000, headersTimeout: 8000 }, async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost')
      const handler = handlers.get(url.pathname.split('/')[1])
      if (!handler)
        return res.writeHead(404).end()
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 6 * 1024 * 1024)
          return res.writeHead(413).end()
        chunks.push(chunk)
      }
      // The gateway combines repeated query fields before dispatching to a function.
      const query = {}
      for (const key of ['host', 'slug']) {
        if (url.searchParams.has(key))
          query[key] = url.searchParams.getAll(key).join(',')
      }
      const { statusCode, headers, body } = await handler({
        httpMethod: req.method,
        queryStringParameters: query,
        body: Buffer.concat(chunks).toString('utf8'),
      })
      const output = responseHeaders(req, headers, domains)
      if (body && !output['Content-Type'])
        output['Content-Type'] = 'text/plain; charset=utf-8'
      res.writeHead(statusCode, output).end(body)
    }
    catch {
      if (!res.destroyed)
        res.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify({ error: 'invalid request' }))
    }
  })
}

if (import.meta.main) {
  const server = createShortlinkHttp((process.env.SHORTLINK_CORS_DOMAINS || '').split(',').filter(Boolean))
  process.once('SIGTERM', () => server.close())
  server.listen(8080, '0.0.0.0')
}
