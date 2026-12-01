import { describe, expect, it, vi } from 'vitest'
import { processQueue } from '../../packages/lifecycle-notifier/worker.mjs'

function database({ failReceipt = false, envelope = { job: { type: 'deletion_requested' }, email: 'test@example.test' } } = {}) {
  const result = row => ({ rows: [row] })
  const outcomes = []
  let released = false
  const client = {
    async query(sql, args) {
      if (sql.includes('claim_mail'))
        return result({ ticket: 'trial-ticket' })
      if (sql.includes('mail_envelope'))
        return result({ value: envelope })
      if (sql.includes('finish_mail')) {
        if (failReceipt)
          throw new Error('Database connection interrupted')
        outcomes.push(args.slice(3))
      }
      return result({})
    },
    release() { released = true },
  }
  const pool = {
    connect: async () => client,
    async query(sql, args) {
      if (sql.includes('mail_batch'))
        return sql.includes('receipt') ? { rows: [] } : result({ id: 'trial-job' })
      if (sql.includes('finish_mail')) {
        expect(released).toBe(true)
        outcomes.push(['submitted', args[3]])
      }
      return result({})
    },
  }
  return { pool, outcomes }
}

const config = { userDailyLimit: 45, opsDailyLimit: 5, templateIds: { deletion_requested: 1 } }
describe('postgreSQL lifecycle notifier', () => {
  it('records an accepted submission after losing the database connection', async () => {
    const { pool, outcomes } = database({ failReceipt: true })
    const send = vi.fn(async () => ({ id: 'provider-receipt' }))
    const report = await processQueue(pool, 'trial', config, { send })
    expect(report).toMatchObject({ submitted: 1, errors: 0 })
    expect(send).toHaveBeenCalledTimes(1)
    expect(outcomes).toEqual([['submitted', 'provider-receipt']])
  })
  it.each([
    ['RequestLimitExceeded', 'request-1', 'retry'],
    ['InvalidParameter', 'request-1', 'failed'],
    ['InternalError', 'request-1', 'unknown'],
    ['RequestLimitExceeded', null, 'unknown'],
  ])('persists %s with request ID %s as %s', async (code, requestId, outcome) => {
    const { pool, outcomes } = database()
    const send = vi.fn(async () => {
      throw Object.assign(new Error('SES request failed'), { code, requestId })
    })
    const report = await processQueue(pool, 'trial', config, { send })
    expect(report[outcome]).toBe(1)
    expect(outcomes).toEqual([[outcome, code]])
  })
  it.each(['cancelled', 'skipped', 'deferred'])('honors the database disposition %s before sending', async (disposition) => {
    const { pool } = database({ envelope: { disposition } })
    const send = vi.fn()
    const report = await processQueue(pool, 'trial', config, { send })
    expect(send).not.toHaveBeenCalled()
    expect(report[disposition]).toBe(1)
  })
})
