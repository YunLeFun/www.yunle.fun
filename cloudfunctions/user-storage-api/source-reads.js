'use strict'

const { delegateStatusHttp, isDelegateStatusHttp } = require('./delegate-status')
const { isMembershipHttp, membershipHttp } = require('./membership-authority')

function sourceRead(event, { db, membershipSecret, delegateSecret, accountToken, environment, callAccountApi }) {
  if (event.path === '/storage-source-read') {
    const membership = isMembershipHttp(event)
    const delegate = isDelegateStatusHttp(event)
    if (membership && !delegate)
      return membershipHttp(event, { db, secret: membershipSecret, environment })
    if (delegate && !membership)
      return delegateStatusHttp(event, { secret: delegateSecret, accountToken, environment, callAccountApi })
  }
  return { statusCode: 404, headers: { 'cache-control': 'no-store' }, body: '' }
}

module.exports = { sourceRead }
