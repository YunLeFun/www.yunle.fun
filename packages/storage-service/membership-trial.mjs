import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { randomBytes } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import authority from '../../cloudfunctions/user-storage-api/membership-authority.js'
import { membershipReader } from './membership.mjs'

export function membershipFixture() {
  const token = randomBytes(32).toString('hex')
  const state = { token, docs: new Map(), fault: '', reads: 0, block: undefined }
  state.handle = async (req, res) => {
    const chunks = []
    for await (const chunk of req)
      chunks.push(chunk)
    const text = Buffer.concat(chunks).toString()
    const event = { httpMethod: req.method, headers: req.headers, body: text }
    assert.equal(authority.isMembershipHttp(event), true)
    const result = await authority.membershipHttp(event, { secret: token, environment: () => authority.tenant, db: {
      collection(name) {
        assert.equal(name, 'user_memberships')
        return { doc(uid) {
          return { field() {
            return this
          }, async get() {
            state.reads++
            if (state.block)
              await state.block()
            if (state.fault === 'sdk')
              return { code: 'DATABASE_COLLECTION_READ_FAILED', data: [] }
            return { data: state.docs.has(uid) ? [state.docs.get(uid)] : [] }
          } }
        } }
      },
    } })
    if (state.fault === 'redirect') {
      res.writeHead(307, { location: '/native-membership' }).end()
      return
    }
    const body = JSON.parse(result.body)
    if (state.fault === 'nonce')
      body.nonce = '0'.repeat(64)
    if (state.fault === 'wrong-owner')
      body.uid = 'foreign'
    if (req.url === '/native-membership')
      body.authority = 'native'
    res.writeHead(result.statusCode, result.headers).end(JSON.stringify(body))
  }
  return state
}

export async function trialMembership({ admin, api, uid, request, token, authorityUrl, membership, reservation }) {
  const mb = 1024 * 1024
  const digest = async () => (await admin.query('SELECT count(*) AS changes FROM file_service.changes')).rows[0].changes
  const endpoint = `${authorityUrl}/membership`
  const bad = membershipReader('shanghai', endpoint, randomBytes(32).toString('hex'))
  const calls = membership.reads
  await assert.rejects(bad(uid), { code: 'FILE_MEMBERSHIP_UNAVAILABLE' })
  assert.equal(membership.reads, calls)
  await assert.rejects(membershipReader('native', endpoint, membership.token)(uid), { code: 'FILE_MEMBERSHIP_UNAVAILABLE' })
  await assert.rejects(api.query('SELECT * FROM file_service.memberships'), { code: '42501' })
  await assert.rejects(admin.query('UPDATE file_service.control SET membership_source=\'native\''), { code: '55000' })

  const quota = () => request('getStorageQuota')
  assert.equal((await quota()).baseQuotaBytes, 100 * mb)
  await admin.query(`UPDATE file_service.quotas SET source_doc=source_doc||'{"addonQuotaBytes":4096,"bonusQuotaBytes":3}'::jsonb WHERE owner_uid=$1`, [uid])
  const now = Date.now()
  const paid = now + 60000
  const play = now + 120000
  membership.docs.set(uid, { _id: uid, userId: uid, level: 2, expireAt: paid, playSubscriptionAccess: [{ expiresAt: play }] })
  const upgraded = await quota()
  assert.deepEqual(upgraded.membership, { isActive: true, level: 2, expireAt: play })
  assert.equal(upgraded.quotaBytes, 1024 * mb + 4099)
  const held = await request('reserveStorageUpload', reservation(120 * mb))
  membership.docs.set(uid, { _id: uid, level: 2, expireAt: now - 1, playSubscriptionAccess: [] })
  const lapsed = await quota()
  assert.equal(lapsed.baseQuotaBytes, 100 * mb)
  assert.equal(lapsed.quotaBytes, 100 * mb + 4099)
  assert.equal(lapsed.isOverQuota, true)
  assert.equal(lapsed.reservedBytes, 120 * mb)
  await request('reserveStorageUpload', reservation(1), await token(uid), 400)
  await request('deleteStorageFile', { reservationId: held.file.reservationId })
  membership.docs.set(uid, { _id: uid, planId: 'renewed', expireAt: paid })
  assert.deepEqual((await quota()).membership, { isActive: true, level: 'renewed', expireAt: paid })
  for (const fault of ['sdk', 'nonce', 'wrong-owner', 'redirect']) {
    membership.fault = fault
    const before = await digest()
    await request('getStorageQuota', {}, await token(uid), 503)
    await request('reserveStorageUpload', reservation(1), await token(uid), 503)
    assert.equal(await digest(), before)
  }
  membership.fault = ''
  const beforeTimeout = await digest()
  membership.block = () => delay(3800)
  await request('reserveStorageUpload', reservation(1), await token(uid), 503)
  assert.equal(await digest(), beforeTimeout)
  membership.block = undefined
  membership.docs.set(uid, { _id: uid, userId: 'mismatched-owner', expireAt: paid })
  await request('getStorageQuota', {}, await token(uid), 503)
  membership.docs.delete(uid)
  assert.deepEqual((await quota()).membership, { isActive: false, level: null, expireAt: null })

  // Expiry may pass during the network round trip with the original request
  // timestamp still before that deadline.
  let expiry
  membership.block = async () => {
    expiry = Date.now() + 80
    membership.docs.set(uid, { _id: uid, expireAt: expiry })
    await delay(120)
  }
  assert.deepEqual((await quota()).membership, { isActive: false, level: null, expireAt: expiry })
  membership.block = undefined
  membership.docs.delete(uid)

  // The control switch drains an already-started quota decision. Restore and
  // subsequent fallback to Shanghai use the same fence and no cached result.
  let entered, resume
  const waiting = new Promise(resolve => entered = resolve)
  const latch = new Promise(resolve => resume = resolve)
  membership.block = async () => {
    entered()
    await latch
  }
  const reading = quota()
  try {
    await waiting
    await admin.query('BEGIN; SET LOCAL lock_timeout=\'150ms\'')
    await assert.rejects(admin.query('UPDATE file_service.control SET mode=\'shadow\''), { code: '55P03' })
  }
  finally {
    await admin.query('ROLLBACK')
    membership.block = undefined
    resume()
    await reading
  }
  await admin.query('UPDATE file_service.control SET mode=\'shadow\'')
  await admin.query('UPDATE file_service.control SET membership_source=\'native\'')
  assert.equal((await quota()).quotaBytes, 100 * mb + 4099)
  await admin.query('UPDATE file_service.control SET membership_source=\'shanghai\',mode=\'writer\'')
  await admin.query(`UPDATE file_service.quotas SET source_doc=source_doc||'{"addonQuotaBytes":0,"bonusQuotaBytes":0}'::jsonb WHERE owner_uid=$1`, [uid])
  await quota()
}
