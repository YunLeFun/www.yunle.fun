export async function sweepResumeBatch(pool, { generation }, limit = 20) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(generation || '')
    || !Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
    throw new Error('Invalid Web Resume worker configuration')
  }
  const result = { scanned: 0, purged: 0, deferred: 0, errors: 0 }
  for (let n = 0; n < limit; n++) {
    const { rows: [claim] } = await pool.query('SELECT * FROM file_service.claim_resume_purge($1)', [generation])
    if (!claim)
      break
    result.scanned++
    const { rows: [row] } = await pool.query('SELECT file_service.finish_resume_purge($1,$2) AS outcome', [generation, claim.attempt])
    if (row.outcome === 'purged')
      result.purged++
    else if (row.outcome === 'deferred')
      result.errors++
    else if (row.outcome === 'expired')
      result.deferred++
    else
      throw new Error('Unconfirmed Web Resume purge outcome')
  }
  return result
}
