import { renderLifecycleEmail } from '../../cloudfunctions/account-lifecycle-notifier/templates.js'
import { looksLikeEmail } from '../transactional-email/recipient.js'

function rejectedOutcome(error) {
  // A timeout, missing provider ID, or server error has an unknown submission outcome.
  if (!error?.requestId || typeof error.code !== 'string')
    return 'unknown'
  if (/^(?:RequestLimitExceeded|LimitExceeded)(?:\.|$)/.test(error.code) || error.code === 'FailedOperation.FrequencyLimit')
    return 'retry'
  if (/^(?:AuthFailure|InvalidParameter|InvalidParameterValue|UnauthorizedOperation)(?:\.|$)/.test(error.code))
    return 'failed'
  return 'unknown'
}

async function dispatch(pool, source, id, config, send) {
  const client = await pool.connect()
  let ticket
  let providerId
  let attempted = false
  let failure
  let failedRollback = false
  try {
    const claim = await client.query('SELECT account_ops.claim_mail($1,$2,$3,$4) AS ticket', [source, id, config.userDailyLimit, config.opsDailyLimit])
    ticket = claim.rows[0].ticket
    if (!ticket)
      return 'notClaimed'
    await client.query('BEGIN')
    await client.query('SET LOCAL idle_in_transaction_session_timeout=\'30s\'')
    const envelope = await client.query('SELECT account_ops.mail_envelope($1,$2,$3) AS value', [source, id, ticket])
    const { disposition, ops, email, job, reason } = envelope.rows[0].value
    let outcome = disposition
    let detail = reason || null
    if (!outcome) {
      const to = ops ? config.opsEmail : email
      if (!looksLikeEmail(to)) {
        outcome = 'deferred'
        detail = ops ? 'ops_recipient_unconfigured' : 'recipient_unresolved'
      }
      else {
        const message = { id, type: job.type, to, ...renderLifecycleEmail(job) }
        if (!Number.isSafeInteger(config.templateIds[job.type]) || config.templateIds[job.type] < 1) {
          outcome = 'deferred'
          detail = 'template_unconfigured'
        }
        else {
          try {
            attempted = true
            const response = await send(message)
            if (!response?.id)
              throw new Error('Missing provider receipt')
            providerId = response.id
            outcome = 'submitted'
            detail = providerId
          }
          catch (error) {
            outcome = rejectedOutcome(error)
            detail = typeof error?.code === 'string' && /^[\w.-]{1,128}$/.test(error.code) ? error.code : 'UnknownError'
          }
        }
      }
    }
    await client.query('SELECT account_ops.finish_mail($1,$2,$3,$4,$5)', [source, id, ticket, outcome, detail])
    await client.query('COMMIT')
    return outcome
  }
  catch (error) {
    try {
      await client.query('ROLLBACK')
    }
    catch { failedRollback = true }
    failure = error
  }
  finally { client.release(failedRollback) }
  // Release the original connection before recording an accepted submission on a fresh connection.
  if (providerId) {
    await pool.query('SELECT account_ops.finish_mail($1,$2,$3,\'submitted\',$4)', [source, id, ticket, providerId])
    return 'submitted'
  }
  if (ticket && !attempted)
    await pool.query('SELECT account_ops.finish_mail($1,$2,$3,\'deferred\',\'dispatch_interrupted\')', [source, id, ticket])
  throw failure
}

export async function processQueue(pool, source, config, { send, status }) {
  const report = { receipts: 0, submitted: 0, retry: 0, failed: 0, unknown: 0, deferred: 0, cancelled: 0, skipped: 0, notClaimed: 0, errors: 0 }
  const submitted = await pool.query('SELECT * FROM account_ops.mail_batch($1,\'receipt\')', [source])
  for (const { id, provider_id, submitted_ms } of submitted.rows) {
    try {
      const result = await status({ messageId: provider_id, submittedAt: Number(submitted_ms) })
      const update = await pool.query('SELECT account_ops.mail_receipt($1,$2,$3,$4) AS applied', [source, id, provider_id, result])
      if (update.rows[0].applied)
        report.receipts++
    }
    catch { report.errors++ }
  }
  const due = await pool.query('SELECT * FROM account_ops.mail_batch($1,\'send\')', [source])
  for (const { id } of due.rows) {
    try {
      const outcome = await dispatch(pool, source, id, config, send)
      report[outcome]++
    }
    catch { report.errors++ }
  }
  const prune = await pool.query('SELECT account_ops.prune_mail($1) AS pruned', [source])
  const inventory = await pool.query('SELECT account_ops.mail_inventory($1) AS inventory', [source])
  return { ...report, pruned: prune.rows[0].pruned, inventory: inventory.rows[0].inventory }
}
