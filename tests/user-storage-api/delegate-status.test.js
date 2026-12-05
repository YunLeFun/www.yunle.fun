import { Buffer } from 'node:buffer'
import { randomBytes } from 'node:crypto'
import { expect, it, vi } from 'vitest'
import status from '../../cloudfunctions/user-storage-api/delegate-status.js'
import sourceReads from '../../cloudfunctions/user-storage-api/source-reads.js'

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
