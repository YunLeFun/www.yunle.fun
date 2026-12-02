'use strict'

const { Buffer } = require('node:buffer')
const { getAccountAccessForUid } = require('./account-access')
const { tokensMatch } = require('./internal')

const contract = 'file-delegate-status/v1'
const tenant = 'yunlefun-8g7ybcxc7345c490'
const header = 'x-yunle-file-delegate-status'
const delegates = new Set(['drive-storage', 'web-resume-storage'])

function oneHeader(event, name) {
  const values = Object.entries(event?.headers || {}).filter(([key]) => key.toLowerCase() === name)
  return values.length === 1 && typeof values[0][1] === 'string' ? values[0][1] : ''
}

function isDelegateStatusHttp(event) {
  return Boolean(event?.httpMethod && oneHeader(event, header) === contract)
}

function reply(statusCode, data) {
  return { statusCode, isBase64Encoded: false, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(data) }
}

async function delegateStatusHttp(event, { secret, environment, callAccountApi, accountToken }) {
  if (event.httpMethod !== 'POST')
    return reply(405, { error: 'method' })
  const auth = oneHeader(event, 'authorization')
  if (!isDelegateStatusHttp(event) || !auth.startsWith('Bearer ') || !tokensMatch(auth.slice(7), secret))
    return reply(403, { error: 'denied' })
  let input
  try {
    if (typeof event.body !== 'string' || Buffer.byteLength(event.body) > 2048)
      return reply(400, { error: 'request' })
    input = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body)
    if (Object.keys(input).length !== 3 || !delegates.has(input.clientId)
      || typeof input.uid !== 'string' || !input.uid || input.uid !== input.uid.trim() || input.uid.length > 64 || input.uid === 'anon'
      || typeof input.nonce !== 'string' || !/^[0-9a-f]{64}$/.test(input.nonce)) {
      return reply(400, { error: 'request' })
    }
  }
  catch { return reply(400, { error: 'request' }) }
  try {
    if (environment() !== tenant)
      throw new Error('Unexpected account source')
    const state = await getAccountAccessForUid(callAccountApi, { serviceToken: accountToken, userId: input.uid })
    const active = state?.state === 'active' && state.restricted === false
    if (!active && !(state?.restricted === true && ['admin_banned', 'deletion_pending', 'deletion_finalizing'].includes(state.state)))
      throw new Error('Unconfirmed account state')
    return reply(200, { uid: input.uid, clientId: input.clientId, nonce: input.nonce, contract, tenant, active })
  }
  catch { return reply(503, { error: 'unavailable' }) }
}

module.exports = { contract, delegateStatusHttp, header, isDelegateStatusHttp, tenant }
