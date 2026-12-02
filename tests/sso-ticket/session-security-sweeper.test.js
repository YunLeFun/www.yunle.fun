import { createRequire } from 'node:module'
import { describe, expect, it, vi } from 'vitest'

const require = createRequire(import.meta.url)
const { SWEEP_LIMIT, TERMINAL_RETENTION_MS, runSessionSweep, sweepDatabase } = require('../../cloudfunctions/session-security-sweeper/index.js')

describe('shared application-session timer sweep', () => {
  it('keeps legacy discovery unchanged until the explicit FC handoff', () => {
    const db = {}
    expect(sweepDatabase(db)).toBe(db)
    expect(sweepDatabase(db, 'cloudbase')).toBe(db)
    expect(() => sweepDatabase(db, 'unexpected')).toThrow()
  })

  it('excludes FC before expiry and retention queries are sorted or limited', () => {
    const fields = []
    const collection = { where(condition) { fields.push(condition) }, doc: vi.fn() }
    const db = { command: { neq: value => ({ neq: value }) }, collection: () => collection, runTransaction: vi.fn() }
    const scoped = sweepDatabase(db, 'external')
    const query = scoped.collection('ylf_app_sessions')
    for (const status of ['active', 'revoked', 'expired'])
      query.where({ status })
    expect(fields).toEqual(['active', 'revoked', 'expired'].map(status => ({ status, appId: { neq: 'fc' } })))
    query.doc('non-fc-record')
    expect(collection.doc).toHaveBeenCalledWith('non-fc-record')
    const action = () => {}
    scoped.runTransaction(action, 3)
    expect(db.runTransaction).toHaveBeenCalledWith(action, 3)
  })

  it('expires active sessions before purging retained terminal records', async () => {
    const calls = []
    const sweeper = {
      sweepExpired: vi.fn(async (input) => {
        calls.push(['expired', input])
        return { scanned: 3, expired: 2 }
      }),
      sweepTerminal: vi.fn(async (input) => {
        calls.push(['terminal', input])
        return { scanned: 1, removed: 1 }
      }),
    }

    await expect(runSessionSweep(sweeper, 2_000_000_000_000)).resolves.toEqual({
      ok: true,
      expired: { scanned: 3, expired: 2 },
      terminal: { scanned: 1, removed: 1 },
    })
    expect(calls).toEqual([
      ['expired', { now: 2_000_000_000_000, limit: SWEEP_LIMIT }],
      ['terminal', { now: 2_000_000_000_000, retentionMs: TERMINAL_RETENTION_MS, limit: SWEEP_LIMIT }],
    ])
  })
})
