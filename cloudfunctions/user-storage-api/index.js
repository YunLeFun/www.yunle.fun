/**
 * 云函数 user-storage-api —— YunLeFun 通用用户云空间状态机。
 *
 * 只处理账号级 shared storage quota / reservation / file lifecycle / app-kind policy。
 * 不解析接入应用的业务文件内容，也不承载 account/profile/wallet 行为。
 */

'use strict'

const process = require('node:process')
const cloudbase = require('@cloudbase/node-sdk')
const { isMembershipHttp, membershipHttp } = require('./membership-authority')
const router = require('./router')

const app = cloudbase.init({ env: cloudbase.SYMBOL_CURRENT_ENV })
const db = app.database()
const callAccountApi = data => app.callFunction({ name: 'account-api', data }).then(r => r.result)

exports.main = async (event) => {
  if (isMembershipHttp(event)) {
    return membershipHttp(event, { db, secret: process.env.FILE_MEMBERSHIP_READ_TOKEN, environment() {
      const runtime = cloudbase.getCloudbaseContext()
      return runtime.TCB_ENV || runtime.SCF_NAMESPACE
    } })
  }
  try {
    return await router.dispatch(event, {
      callAccountApi,
      cloudbaseApp: app,
      db,
      webResumeStorageToken: process.env.WEB_RESUME_STORAGE_INTERNAL_TOKEN || '',
      driveStorageToken: process.env.DRIVE_STORAGE_INTERNAL_TOKEN || '',
      webResumeSweeperToken: process.env.WEB_RESUME_SWEEPER_INTERNAL_TOKEN || '',
    })
  }
  catch (err) {
    console.error('[user-storage-api] 处理失败:', event?.action, err.message)
    throw err
  }
}

exports._private = router
