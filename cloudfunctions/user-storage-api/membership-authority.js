'use strict'

const { Buffer } = require('node:buffer')
const { tokensMatch } = require('./internal')
const { membershipAccessExpiry } = require('./lib/membership')

const contract = 'file-quota-membership/v1'
const tenant = 'yunlefun-8g7ybcxc7345c490'

function isMembershipHttp(event) {
  return !!event?.httpMethod && Object.entries(event.headers || {}).some(([key, value]) =>
    key.toLowerCase() === 'x-yunle-storage-membership' && value === contract)
}

function validRequest(request) {
  return request && Object.keys(request).length === 3 && request.contract === contract
    && typeof request.uid === 'string' && request.uid.length > 0 && request.uid.length <= 64
    && request.uid === request.uid.trim() && request.uid !== 'anon'
    && typeof request.nonce === 'string' && /^[0-9a-f]{64}$/.test(request.nonce)
}

function validMembership(record) {
  if (record === null)
    return true
  return record && typeof record === 'object' && Object.keys(record).length === 2
    && (record.expireAt === null || (Number.isFinite(record.expireAt) && record.expireAt > 0))
    && (record.level === null || (typeof record.level === 'string' && record.level.length > 0 && record.level.length <= 128)
      || (Number.isSafeInteger(record.level) && record.level !== 0))
}

function response(statusCode, value) {
  return { statusCode, isBase64Encoded: false, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(value) }
}

async function membershipHttp(event, { db, secret, environment }) {
  if (event.httpMethod !== 'POST')
    return response(405, { error: 'method' })
  const authorization = Object.entries(event.headers || {}).filter(([key]) => key.toLowerCase() === 'authorization')
  if (authorization.length !== 1 || typeof authorization[0][1] !== 'string'
    || !authorization[0][1].startsWith('Bearer ') || !tokensMatch(authorization[0][1].slice(7), secret)) {
    return response(403, { error: 'denied' })
  }
  let request
  try {
    if (typeof event.body !== 'string' || Buffer.byteLength(event.body) > 2048)
      return response(400, { error: 'request' })
    request = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body)
    if (!validRequest(request))
      return response(400, { error: 'request' })
  }
  catch { return response(400, { error: 'request' }) }
  try {
    if (environment() !== tenant)
      throw new Error('Unexpected membership source')
    // Keep the exact point lookup used by the original file quota service.
    // Outside transactions the Node SDK returns a list, including [] on absence.
    const result = await db.collection('user_memberships').doc(request.uid).field({ _id: true, userId: true, expireAt: true, level: true, planId: true, playSubscriptionAccess: true }).get()
    if (result?.code || !Array.isArray(result?.data) || result.data.length > 1)
      throw new Error('Membership read unconfirmed')
    const doc = result.data[0]
    if (result.data.length && (!doc || doc._id !== request.uid || (doc.userId != null && doc.userId !== request.uid)))
      throw new Error('Membership owner differs')
    const membership = doc ? { expireAt: membershipAccessExpiry(doc), level: doc.level || doc.planId || null } : null
    if (!validMembership(membership))
      throw new Error('Invalid quota membership fields')
    return response(200, { ...request, tenant, authority: 'shanghai', membership })
  }
  catch { return response(503, { error: 'unavailable' }) }
}

module.exports = { contract, isMembershipHttp, membershipHttp, tenant, validMembership }
