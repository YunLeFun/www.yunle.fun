import { Buffer } from 'node:buffer'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { expect, it, vi } from 'vitest'
import status from '../../cloudfunctions/user-storage-api/delegate-status.js'
import sourceReads from '../../cloudfunctions/user-storage-api/source-reads.js'
import { createIdentity } from '../../packages/storage-service/auth.mjs'

const token = randomBytes(32).toString('hex')
const internal = randomBytes(32).toString('hex')
const uid = 'Original-user-007'
const nonce = randomBytes(32).toString('hex')
const request = { clientId: 'drive-storage', uid, nonce }
const headers = { authorization: `Bearer ${token}`, [status.header]: status.contract }
const event = { httpMethod: 'POST', headers, body: JSON.stringify(request) }
const source = { secret: token, accountToken: internal, environment: () => status.tenant }

it('routes only the exact read path and exactly one contract through the legacy HTTP entry', async () => {
  for (const change of [
    { path: '/storage-source-read/child', headers },
    { path: '/storage-source-read', headers: {} },
    { path: '/storage-source-read', headers: { ...headers, 'x-yunle-storage-membership': 'file-quota-membership/v1' } },
  ]) {
    const reply = await sourceReads.sourceRead({ ...event, ...change, action: 'getStorageQuota' }, {})
    expect(reply.statusCode).toBe(404)
  }
  const denied = await sourceReads.sourceRead({ ...event, path: '/storage-source-read', headers: { [status.header]: status.contract } }, {})
  expect(denied.statusCode).toBe(403)
})

it('reads only the delegated UID via the original account restriction check', async () => {
  for (const [state, active] of [['active', true], ['admin_banned', false], ['deletion_pending', false], ['deletion_finalizing', false]]) {
    const callAccountApi = vi.fn().mockResolvedValue({ state, restricted: !active, publicReason: 'private reason' })
    const reply = await status.delegateStatusHttp({ ...event, isBase64Encoded: true, body: Buffer.from(event.body).toString('base64') }, { ...source, callAccountApi })
    expect(callAccountApi).toHaveBeenCalledWith({ action: 'getAccountAccessForUser', serviceToken: internal, userId: uid })
    expect(reply.headers['cache-control']).toBe('no-store')
    expect(JSON.parse(reply.body)).toEqual({ ...request, contract: status.contract, tenant: status.tenant, active })
  }
})

it('requires the independent HTTP contract, credential, tenant and confirmed state', async () => {
  const callAccountApi = vi.fn()
  const deps = { ...source, callAccountApi }
  for (const [change, code] of [
    [{ httpMethod: 'GET' }, 405],
    [{ headers: { ...headers, authorization: `Bearer ${internal}` } }, 403],
    [{ headers: { ...headers, Authorization: `Bearer ${token}` } }, 403],
    [{ headers: { ...headers, [status.header]: 'other-contract' } }, 403],
    [{ body: JSON.stringify({ ...request, clientId: 'ordinary-oidc' }) }, 400],
    [{ body: JSON.stringify({ ...request, uid: ' anon ' }) }, 400],
    [{ body: JSON.stringify({ ...request, operation: 'reserveStorageUpload' }) }, 400],
  ]) {
    expect((await status.delegateStatusHttp({ ...event, ...change }, deps)).statusCode).toBe(code)
  }
  expect((await status.delegateStatusHttp(event, { ...deps, environment: () => 'wrong-tenant' })).statusCode).toBe(503)
  expect(callAccountApi).not.toHaveBeenCalled()
  for (const state of [{ restricted: false }, { state: 'admin_banned', restricted: false }, null]) {
    callAccountApi.mockResolvedValueOnce(state)
    expect((await status.delegateStatusHttp(event, deps)).statusCode).toBe(503)
  }
})

it('uses the live source only after verifying the named delegate and rejects stale or unavailable decisions', async () => {
  let state = { state: 'active', restricted: false }
  let previous
  let replay = false
  let unavailable = false
  const lookups = []
  const keys = await generateKeyPair('EdDSA')
  const jwk = { ...await exportJWK(keys.publicKey), kid: 'test', alg: 'EdDSA' }
  let directLookups = 0
  const server = createServer(async (req, res) => {
    if (req.url === '/jwks')
      return res.writeHead(200).end(JSON.stringify({ keys: [jwk] }))
    const body = []
    for await (const part of req) body.push(part)
    if (req.url === '/issuer' && req.headers.authorization === `Bearer ${internal}`) {
      const data = JSON.parse(Buffer.concat(body))
      if (data.clientId === 'direct' && data.uid === uid && !req.headers[status.header]) {
        directLookups++
        return res.writeHead(200).end(JSON.stringify({ ...data, active: true }))
      }
    }
    if (req.url !== '/delegates' || unavailable)
      return res.writeHead(503).end()
    const reply = await status.delegateStatusHttp({ headers: req.headers, httpMethod: req.method, body: Buffer.concat(body).toString() }, {
      ...source,
      callAccountApi(input) {
        lookups.push(input)
        return state
      },
    })
    res.writeHead(reply.statusCode, reply.headers).end(replay ? previous : reply.body)
    previous = reply.body
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    const origin = `http://127.0.0.1:${server.address().port}`
    const driveToken = randomBytes(32).toString('hex')
    const resumeToken = randomBytes(32).toString('hex')
    const options = { issuer: origin, audience: origin, clients: ['direct'], statusUrl: `${origin}/issuer`, statusSecret: internal, driveToken, resumeToken }
    const check = createIdentity({ ...options, legacyDelegateStatusUrl: `${origin}/delegates`, legacyDelegateStatusSecret: token })
    const drive = { action: 'invokeForDriveAsset', operation: 'getStorageQuota', appId: 'drive', userId: uid, serviceToken: driveToken }
    const resume = { ...drive, action: 'invokeForWebResume', appId: 'web-resume', serviceToken: resumeToken }
    await expect(check({ ...drive, serviceToken: resumeToken })).rejects.toMatchObject({ status: 403 })
    await expect(check({ action: 'listStorageFiles' })).rejects.toMatchObject({ status: 401 })
    const direct = await new SignJWT({ azp: 'direct', client_id: 'direct', scope: 'files:read' })
      .setProtectedHeader({ typ: 'at+jwt', kid: 'test', alg: 'EdDSA' })
      .setSubject(uid)
      .setIssuer(origin)
      .setAudience(origin)
      .setIssuedAt()
      .setExpirationTime('4m')
      .sign(keys.privateKey)
    await expect(check({ action: 'listStorageFiles' }, `Bearer ${direct}`)).resolves.toBe(uid)
    expect(directLookups).toBe(1)
    expect(lookups).toHaveLength(0)
    await expect(check(drive)).resolves.toBe(uid)
    await expect(check(resume)).resolves.toBe(uid)
    replay = true
    await expect(check(resume)).rejects.toMatchObject({ status: 503 })
    replay = false
    state = { state: 'deletion_pending', restricted: true }
    await expect(check(drive)).rejects.toMatchObject({ status: 403 })
    unavailable = true
    await expect(check(drive)).rejects.toMatchObject({ status: 503 })
    await expect(createIdentity(options)(drive)).rejects.toMatchObject({ status: 503 })
    expect(() => createIdentity({ ...options, legacyDelegateStatusUrl: origin, legacyDelegateStatusSecret: internal })).toThrow()
  }
  finally { await new Promise(resolve => server.close(resolve)) }
})
