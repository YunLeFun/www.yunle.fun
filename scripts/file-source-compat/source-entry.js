// This file is added to the legacy ZIP. index.main and its complete dependency tree stay intact.
'use strict'

const process = require('node:process')
const cloudbase = require('@cloudbase/node-sdk')
const original = require('./index')
const { assertDriveAssetDelegation, assertWebResumeDelegation, assertWebResumeSweeper } = require('./internal')
const { isDelegateStatusHttp, delegateStatusHttp } = require('./quota-read/delegate-status')
const { isMembershipHttp, membershipHttp } = require('./quota-read/membership-authority')
const { getCallerUid } = require('./router')
const { admitSourceStorage } = require('./source-fence')

const app = cloudbase.init({ env: cloudbase.SYMBOL_CURRENT_ENV })
const db = app.database()

function environment() {
  const runtime = cloudbase.getCloudbaseContext()
  return runtime.TCB_ENV || runtime.SCF_NAMESPACE
}

exports.main = async (event, context) => {
  if (event?.httpMethod !== undefined || event?.requestContext !== undefined) {
    const member = isMembershipHttp(event)
    const delegate = isDelegateStatusHttp(event)
    if (event.path === '/storage-source-read' && member && !delegate)
      return membershipHttp(event, { db, secret: process.env.FILE_MEMBERSHIP_READ_TOKEN, environment })
    if (event.path === '/storage-source-read' && delegate && !member) {
      return delegateStatusHttp(event, {
        secret: process.env.FILE_DELEGATE_STATUS_READ_TOKEN,
        environment,
        accountToken: process.env.ACCOUNT_API_INTERNAL_TOKEN,
        callAccountApi: data => app.callFunction({ name: 'account-api', data }).then(r => r.result),
      })
    }
    return { statusCode: 404, isBase64Encoded: false, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: '{"error":"unknown file reader"}' }
  }
  const mode = process.env.FILE_STORAGE_SOURCE_FENCE
  if (mode) {
    switch (event?.action) {
      case 'invokeForDriveAsset':
        assertDriveAssetDelegation(event, process.env.DRIVE_STORAGE_INTERNAL_TOKEN || '')
        break
      case 'invokeForWebResume':
        assertWebResumeDelegation(event, process.env.WEB_RESUME_STORAGE_INTERNAL_TOKEN || '')
        break
      case 'sweepWebResumeTrash':
        assertWebResumeSweeper(event, process.env.WEB_RESUME_SWEEPER_INTERNAL_TOKEN || '')
        break
      default:
        if (!getCallerUid(app))
          throw new Error('请先登录')
    }
    await admitSourceStorage(db, mode)
  }
  if (event?.action === 'downloadStorageFile' || (event?.operation === 'downloadStorageFile'
    && ['invokeForDriveAsset', 'invokeForWebResume'].includes(event?.action))) {
    return require('./download-index').main(event, context)
  }
  return original.main(event, context)
}
