/** 将账号封禁到期维护与注销清理编排在同一定时任务中，故障彼此隔离。 */

'use strict'

async function runAccountMaintenance({ expireRestrictions, sweepDeletions, deletionWriter = 'cloudbase' }) {
  let restrictions
  try {
    restrictions = { ok: true, ...(await expireRestrictions()) }
  }
  catch (error) {
    console.error('[account-maintenance] expire restrictions failed', error)
    restrictions = { ok: false, error: error?.name || 'Error' }
  }

  if (!['cloudbase', 'frozen', 'postgres'].includes(deletionWriter))
    throw new Error('未知账号注销来源')
  const deletions = deletionWriter === 'cloudbase'
    ? await sweepDeletions()
    : { ok: true, mode: deletionWriter, scanned: 0, completed: 0, failed: 0 }
  return { restrictions, deletions }
}

module.exports = { runAccountMaintenance }
