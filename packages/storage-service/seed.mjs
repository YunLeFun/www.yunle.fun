import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import pg from 'pg'

const groups = ['quotas', 'files', 'memberships']

export function validateSnapshot(envelope) {
  const { snapshot, sha256, tenant, counts, format } = envelope
  assert.equal(format, 1)
  assert.equal(tenant, 'yunlefun-8g7ybcxc7345c490')
  assert.equal(createHash('sha256').update(JSON.stringify(snapshot)).digest('hex'), sha256)
  for (const group of groups) {
    assert.ok(Array.isArray(snapshot[group]) && counts[group] === snapshot[group].length)
    assert.equal(new Set(snapshot[group].map(row => row._id)).size, counts[group])
    assert.ok(snapshot[group].every(row => typeof row._id === 'string' && row._id))
  }
  for (const file of snapshot.files) {
    if (file.status === 'active' || file.status === 'reserved' || file.status === 'finalizing') {
      const size = file.status === 'active' ? file.sizeBytes : file.reservedSizeBytes ?? file.sizeBytes
      assert.ok(Number.isSafeInteger(size) && size >= 0, 'Invalid accounted file size')
    }
  }
  const quotas = snapshot.quotas.map((q) => {
    assert.ok(typeof q.userId === 'string' && q.userId)
    return { ...q, ...(q._id === q.userId ? {} : { legacyQuotaId: q._id }), _id: q.userId }
  })
  assert.ok(snapshot.memberships.every(m => !m.userId || m.userId === m._id))
  return { ...snapshot, quotas }
}

async function insertSnapshot(client, docs, fileIds) {
  for (const q of docs.quotas)
    await client.query('INSERT INTO file_service.quotas (source_doc) VALUES ($1)', [q])
  for (const f of docs.files)
    await client.query('INSERT INTO file_service.files (id,source_doc) VALUES (coalesce($1::uuid,uuidv7()),$2)', [fileIds.get(f._id), f])
  for (const m of docs.memberships)
    await client.query('INSERT INTO file_service.memberships (owner_uid,source_doc) VALUES($1,$2)', [m._id, m])
}

export async function reconcileQuotas(client) {
  const { rows: [check] } = await client.query(`SELECT NOT EXISTS (
    SELECT 1 FROM file_service.quotas q LEFT JOIN file_service.files f USING (owner_uid)
    GROUP BY q.owner_uid,q.source_doc HAVING (q.source_doc->>'usedBytes')::bigint <>
    coalesce(sum((f.source_doc->>'sizeBytes')::bigint) FILTER (WHERE f.status='active'),0)
    OR (q.source_doc->>'reservedBytes')::bigint <> coalesce(sum(coalesce(f.source_doc->>'reservedSizeBytes',f.source_doc->>'sizeBytes')::bigint)
      FILTER (WHERE f.status IN ('reserved','finalizing')),0)) AS reconciled`)
  assert.equal(check.reconciled, true, 'File quota mismatch')
}

async function inspectTarget(client, docs, sourceDigest, envelope) {
  const fileIds = new Map()
  const hash = createHash('sha256').update(JSON.stringify([envelope.tenant, sourceDigest, envelope.sha256]))
  let matches = true
  for (const group of groups) {
    const key = group === 'files' ? 'source_id' : 'owner_uid'
    const id = group === 'files' ? 'id' : 'NULL'
    const { rows } = await client.query(`SELECT ${key} AS key,${id} AS id,source_doc::text AS doc FROM file_service.${group} ORDER BY ${key} COLLATE "C"`)
    const expected = new Map(docs[group].map(row => [row._id, row]))
    matches &&= rows.length === expected.size
    for (const row of rows) {
      hash.update(JSON.stringify([group, row.key, row.id, row.doc]))
      matches &&= isDeepStrictEqual(JSON.parse(row.doc), expected.get(row.key))
      if (group === 'files')
        fileIds.set(row.key, row.id)
    }
  }
  return { plan: hash.digest('hex'), fileIds, matches }
}

// Passing refresh='plan' rehearses the replacement and rolls the transaction back.
// A digest from that rehearsal binds apply to the complete old target and final source.
export async function seed(client, envelope, refresh) {
  const docs = validateSnapshot(envelope)
  if (refresh !== undefined && refresh !== 'plan')
    assert.match(refresh, /^[a-f0-9]{64}$/)
  await client.query('BEGIN')
  try {
    await client.query('SELECT pg_advisory_xact_lock(842709, 1)')
    const { rows: [prior] } = await client.query('SELECT source_digest,mode FROM file_service.control')
    let fileIds = new Map()
    let plan
    if (refresh !== undefined) {
      assert.equal(prior?.mode, 'shadow', 'Only an initialized shadow can be refreshed')
      await client.query(`LOCK TABLE file_service.files, file_service.quotas, file_service.memberships,
        file_service.changes, file_service.object_deletions IN SHARE ROW EXCLUSIVE MODE`)
      const { rows: [state] } = await client.query(`SELECT NOT EXISTS (SELECT FROM file_service.changes)
        AND NOT EXISTS (SELECT FROM file_service.object_deletions) AS pristine`)
      assert.ok(state.pristine, 'Target has writer history or pending object deletions')
      const before = await inspectTarget(client, docs, prior.source_digest, envelope)
      plan = before.plan
      fileIds = before.fileIds
      if (prior.source_digest === envelope.sha256) {
        assert.ok(before.matches, 'Target documents disagree with the recorded source digest')
        await client.query('ROLLBACK')
        return { refreshed: false, current: true }
      }
      if (refresh !== 'plan')
        assert.equal(refresh, plan, 'Source or target changed since rehearsal')
      await client.query('DELETE FROM file_service.files')
      await client.query('DELETE FROM file_service.quotas')
      await client.query('DELETE FROM file_service.memberships')
    }
    else if (prior) {
      assert.equal(prior.source_digest, envelope.sha256, 'Already initialized from a different snapshot')
      await client.query('COMMIT')
      return false
    }
    else {
      const { rows: [state] } = await client.query(`SELECT NOT EXISTS (SELECT FROM file_service.files) AND NOT EXISTS (SELECT FROM file_service.quotas)
        AND NOT EXISTS (SELECT FROM file_service.memberships) AND NOT EXISTS (SELECT FROM file_service.object_deletions) AND NOT EXISTS (SELECT FROM file_service.changes) AS empty`)
      assert.ok(state.empty, 'File tables must be empty')
    }
    await insertSnapshot(client, docs, fileIds)
    await reconcileQuotas(client)
    const after = await inspectTarget(client, docs, envelope.sha256, envelope)
    assert.ok(after.matches, 'Full destination readback differs from the source')
    for (const [key, id] of fileIds) {
      if (after.fileIds.has(key))
        assert.equal(after.fileIds.get(key), id, 'Surviving file UUID changed')
    }
    if (refresh === undefined)
      await client.query('INSERT INTO file_service.control (source_digest) VALUES ($1)', [envelope.sha256])
    else
      await client.query('UPDATE file_service.control SET source_digest=$1 WHERE singleton', [envelope.sha256])
    await client.query(refresh === 'plan' ? 'ROLLBACK' : 'COMMIT')
    return refresh === undefined ? true : { plan, refreshed: refresh !== 'plan', current: false }
  }
  catch (error) {
    await client.query('ROLLBACK')
    throw error
  }
}

async function main() {
  if (process.stdin.isTTY || !process.env.PGHOST || !process.env.PGDATABASE || !process.env.PGUSER)
    throw new Error('Pipe a complete storage snapshot and configure a dedicated database')
  const args = process.argv.slice(2)
  let refresh
  if (args.length) {
    if (args.length === 1 && args[0] === '--plan-refresh') {
      refresh = 'plan'
    }
    else {
      assert.ok(args.length === 2 && args[0] === '--apply-refresh' && /^[a-f0-9]{64}$/.test(args[1]), 'Invalid refresh arguments')
      refresh = args[1]
    }
  }
  const chunks = []
  for await (const chunk of process.stdin)
    chunks.push(chunk)
  const ssl = process.env.PGSSLROOTCERT ? { ca: readFileSync(process.env.PGSSLROOTCERT), rejectUnauthorized: true } : !['127.0.0.1', 'localhost', '::1'].includes(process.env.PGHOST)
  const db = new pg.Client({ ssl, application_name: 'storage-seed' })
  await db.connect()
  try {
    const input = JSON.parse(Buffer.concat(chunks))
    const result = await seed(db, input, refresh)
    process.stdout.write(`${JSON.stringify({ ...(refresh === undefined ? { imported: result } : result), counts: input.counts, sha256: input.sha256 })}\n`)
  }
  finally { await db.end() }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => {
    process.stderr.write('File seed failed. Check the source snapshot, destination and quota totals.\n')
    process.exitCode = 1
  })
}
