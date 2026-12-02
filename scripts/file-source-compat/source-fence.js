'use strict'

const COLLECTION = 'storage_migration_control'
const RECORD = 'legacy-file-service'

// Every admitted legacy operation and the operator's freeze update the same
// document. No worker may use a cached mode or pass a request-supplied override.
async function admitSourceStorage(db, setting) {
  if (setting === undefined || setting === '')
    return
  if (setting !== 'required')
    throw new Error('文件迁移准入配置无效')
  const result = await db.collection(COLLECTION)
    .where({ _id: RECORD, protocol: 1, mode: 'open' })
    .update({ admissions: db.command.inc(1) })
  const code = result?.code
  if ((code !== undefined && code !== 0 && code !== '0') || (result?.updated ?? result?.modifiedCount) !== 1)
    throw Object.assign(new Error('云空间迁移维护中，请稍后重试'), { code: 'STORAGE_SOURCE_FENCED' })
}

module.exports = { admitSourceStorage }
