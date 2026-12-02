import { Buffer } from 'node:buffer'
import { randomBytes } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import authority from '../../cloudfunctions/user-storage-api/membership-authority.js'

const secret = randomBytes(32).toString('hex')
const uid = 'Canonical:UID'
const request = { contract: authority.contract, uid, nonce: randomBytes(32).toString('hex') }
const event = { httpMethod: 'POST', headers: { 'authorization': `Bearer ${secret}`, 'X-Yunle-Storage-Membership': authority.contract }, body: JSON.stringify(request) }
function fixture(result) {
  const read = vi.fn(async () => result)
  return {
    read,
    secret,
    environment: () => authority.tenant,
    db: { collection(name) {
      expect(name).toBe('user_memberships')
      return { doc(id) {
        expect(id).toBe(uid)
        return { field(fields) {
          expect(fields).toEqual({ _id: true, userId: true, expireAt: true, level: true, planId: true, playSubscriptionAccess: true })
          return { get: read }
        } }
      } }
    } },
  }
}

describe('file quota membership authority', () => {
  it('keeps ordinary events outside the dedicated HTTP operation', () => {
    expect(authority.isMembershipHttp(event)).toBe(true)
    expect(authority.isMembershipHttp({ action: 'getStorageQuota', headers: event.headers })).toBe(false)
    expect(authority.isMembershipHttp({ ...event, headers: {} })).toBe(false)
  })

  it('binds a minimum projection to the caller request and actual runtime tenant', async () => {
    const end = 1760000000000
    const source = fixture({ data: [{ _id: uid, planId: 'member', expireAt: end, providerReceipt: 'fixture', playSubscriptionAccess: [{ expiresAt: end + 100 }, { expiresAt: -3 }] }] })
    const reply = await authority.membershipHttp({ ...event, body: Buffer.from(event.body).toString('base64'), isBase64Encoded: true }, source)
    expect(reply.statusCode).toBe(200)
    expect(JSON.parse(reply.body)).toEqual({ ...request, tenant: authority.tenant, authority: 'shanghai', membership: { level: 'member', expireAt: end + 100 } })
    expect(reply.headers['cache-control']).toBe('no-store')
    const mismatch = { ...source, environment: () => 'other' }
    expect((await authority.membershipHttp(event, mismatch)).statusCode).toBe(503)
    expect(source.read).toHaveBeenCalledTimes(1)
  })

  it('requires the dedicated token and exactly the request fields before reading an account', async () => {
    const source = fixture({ data: [] })
    expect((await authority.membershipHttp(event, { ...source, secret: '' })).statusCode).toBe(403)
    expect((await authority.membershipHttp({ ...event, headers: { authorization: 'Bearer invalid' } }, source)).statusCode).toBe(403)
    expect((await authority.membershipHttp({ ...event, httpMethod: 'GET' }, source)).statusCode).toBe(405)
    for (const input of [{ ...request, nonce: 'previous' }, { ...request, uid: 'anon' }, { ...request, expireAt: 10 }, { ...request, uid: ' uid' }]) {
      expect((await authority.membershipHttp({ ...event, body: JSON.stringify(input) }, source)).statusCode).toBe(400)
    }
    expect(source.read).not.toHaveBeenCalled()
    expect(JSON.parse((await authority.membershipHttp(event, source)).body).membership).toBe(null)
  })

  it('fails closed on source errors, ambiguous ownership, and unsupported records', async () => {
    for (const result of [undefined, { code: 'denied', data: [] }, { data: {} }, { data: [null] }, { data: [{ _id: 'other' }] }, { data: [{ _id: uid, userId: 'other' }] }, { data: [{ _id: uid, level: {} }] }, { data: [{ _id: uid }, { _id: uid }] }]) {
      expect((await authority.membershipHttp(event, fixture(result))).statusCode).toBe(503)
    }
  })
})
