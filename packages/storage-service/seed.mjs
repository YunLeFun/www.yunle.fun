import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import pg from 'pg'

export async function seed(client, envelope) {
  const { snapshot, sha256, tenant, counts, format } = envelope
  assert.equal(format, 1)
  assert.equal(tenant, 'yunlefun-8g7ybcxc7345c490')
  assert.equal(createHash('sha256').update(JSON.stringify(snapshot)).digest('hex'), sha256)
  for (const group of ['files', 'quotas', 'memberships']) {
    assert.ok(Array.isArray(snapshot[group]) && counts[group] === snapshot[group].length)
    assert.equal(new Set(snapshot[group].map(row => row._id)).size, counts[group])
  }
  await client.query('BEGIN')
  try {
    await client.query('SELECT pg_advisory_xact_lock(842709, 1)')
    const { rows: [prior] } = await client.query('SELECT source_digest FROM file_service.control')
    if (prior) {
      assert.equal(prior.source_digest, sha256, 'Already initialized from a different snapshot')
      await client.query('COMMIT')
      return false
    }
    const { rows: [state] } = await client.query(`SELECT NOT EXISTS (SELECT FROM file_service.files) AND NOT EXISTS (SELECT FROM file_service.quotas)
      AND NOT EXISTS (SELECT FROM file_service.memberships) AND NOT EXISTS (SELECT FROM file_service.object_deletions) AND NOT EXISTS (SELECT FROM file_service.changes) AS empty`)
    assert.equal(state.empty, true, 'File tables must be empty')
    for (const q of snapshot.quotas) {
      assert.ok(typeof q._id === 'string' && typeof q.userId === 'string' && q.userId)
      await client.query('INSERT INTO file_service.quotas (source_doc) VALUES ($1)', [{ ...q, ...(q._id === q.userId ? {} : { legacyQuotaId: q._id }), _id: q.userId }])
    }
    for (const f of snapshot.files)
      await client.query('INSERT INTO file_service.files (source_doc) VALUES ($1)', [f])
    for (const m of snapshot.memberships) {
      assert.ok(typeof m._id === 'string' && m._id && (!m.userId || m.userId === m._id))
      await client.query('INSERT INTO file_service.memberships (owner_uid,source_doc) VALUES($1,$2)', [m._id, m])
    }
    const { rows: [check] } = await client.query(`SELECT NOT EXISTS (
      SELECT 1 FROM file_service.quotas q LEFT JOIN file_service.files f USING (owner_uid)
      GROUP BY q.owner_uid,q.source_doc HAVING (q.source_doc->>'usedBytes')::bigint <>
      coalesce(sum((f.source_doc->>'sizeBytes')::bigint) FILTER (WHERE f.status='active'),0)
      OR (q.source_doc->>'reservedBytes')::bigint <> coalesce(sum(coalesce(f.source_doc->>'reservedSizeBytes',f.source_doc->>'sizeBytes')::bigint)
        FILTER (WHERE f.status IN ('reserved','finalizing')),0)) AS reconciled`)
    assert.equal(check.reconciled, true, 'File quota mismatch')
    await client.query('INSERT INTO file_service.control (source_digest) VALUES ($1)', [sha256])
    await client.query('COMMIT')
    return true
  }
  catch (error) {
    await client.query('ROLLBACK')
    throw error
  }
}

async function main() {
  if (process.stdin.isTTY || !process.env.PGHOST || !process.env.PGDATABASE || !process.env.PGUSER)
    throw new Error('Pipe a complete storage snapshot and configure a dedicated database')
  const chunks = []
  for await (const chunk of process.stdin)
    chunks.push(chunk)
  const ssl = process.env.PGSSLROOTCERT ? { ca: readFileSync(process.env.PGSSLROOTCERT), rejectUnauthorized: true } : !['127.0.0.1', 'localhost', '::1'].includes(process.env.PGHOST)
  const db = new pg.Client({ ssl, application_name: 'storage-seed' })
  await db.connect()
  try {
    const input = JSON.parse(Buffer.concat(chunks))
    const imported = await seed(db, input)
    process.stdout.write(`${JSON.stringify({ imported, counts: input.counts, sha256: input.sha256 })}\n`)
  }
  finally { await db.end() }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => {
    process.stderr.write('File seed failed. Check the source snapshot, destination and quota totals.\n')
    process.exitCode = 1
  })
}
