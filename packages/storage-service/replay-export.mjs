import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import pg from 'pg'
import { assertPrivateStorageKey } from '../../cloudfunctions/user-storage-api/cos-storage.js'
import { reconcileQuotas, validateSnapshot } from './seed.mjs'

const files = 'user_storage_files'
const quotas = 'user_storage_quotas'
const tenant = 'yunlefun-8g7ybcxc7345c490'
const digestPattern = /^[0-9a-f]{64}$/
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const decimal = /^[1-9]\d*$/

// Sort object fields recursively and preserve array order. Reject numbers that cannot
// round-trip through both the legacy SDK and the CloudBase integer representation.
export function replayDigest(value) {
  function canonical(item) {
    if (typeof item === 'number')
      assert.ok(Number.isSafeInteger(item), 'Unsafe numeric value in replay')
    if (Array.isArray(item))
      return `[${item.map(canonical).join(',')}]`
    if (item && typeof item === 'object')
      return `{${Object.keys(item).sort().map(k => `${JSON.stringify(k)}:${canonical(item[k])}`).join(',')}}`
    return JSON.stringify(item)
  }
  return createHash('sha256').update(canonical(value)).digest('hex')
}

function assertText(value) {
  assert.ok(typeof value === 'string' && value.length > 0, 'Missing legacy identity')
}

function inspectTransactions(transactions) {
  assert.ok(Array.isArray(transactions))
  const seenTx = new Set()
  const bySeq = []
  const previousImages = new Map()
  let first = 0n
  for (const { tx, changes } of transactions) {
    assert.match(tx, decimal)
    assert.ok(!seenTx.has(tx) && Array.isArray(changes) && changes.length > 0, 'Invalid transaction group')
    seenTx.add(tx)
    assert.ok(BigInt(changes[0].seq) > first, 'Unordered transaction groups')
    first = BigInt(changes[0].seq)
    let previous = 0n
    for (const { seq, collection, key, uid, before, after } of changes) {
      assert.match(seq, decimal)
      assert.ok(BigInt(seq) > previous, 'Unordered events in transaction')
      previous = BigInt(seq)
      assert.ok(collection === files || collection === quotas, 'Unsupported replay collection')
      assertText(uid)
      assertText(key)
      assert.ok(before !== undefined && after !== undefined && (before !== null || after !== null), 'Missing journal image')
      for (const doc of [before, after].filter(d => d !== null)) {
        assert.ok(doc._id === key && doc.userId === uid, 'Journal identity mismatch')
        if (collection === quotas)
          assert.ok(!Object.hasOwn(doc, 'legacyQuotaId'), 'Internal quota mapping in replay')
      }
      const id = JSON.stringify([collection, key])
      const prior = previousImages.get(id)
      if (prior)
        assert.ok(prior.uid === uid && isDeepStrictEqual(prior.after, before), 'Inconsistent journal image chain')
      previousImages.set(id, { uid, after })
      bySeq.push({ seq: previous, group: seenTx.size, uid })
    }
  }
  // PostgreSQL sequence allocation can interleave two transactions. The service
  // serializes each owner. A group must never span another group for that owner.
  bySeq.sort((a, b) => a.seq < b.seq ? -1 : a.seq > b.seq ? 1 : 0)
  let previous = 0n
  const owners = new Map()
  for (const { seq, group, uid } of bySeq) {
    assert.ok(seq > previous, 'Duplicate journal sequence')
    previous = seq
    assert.ok(group >= (owners.get(uid) ?? 0), 'Interleaved transactions for the same owner')
    owners.set(uid, group)
  }
}

export function validateReplay({ packet, sha256 }) {
  assert.equal(packet.format, 1)
  assert.equal(packet.tenant, tenant)
  assert.match(packet.generation, uuid)
  assert.match(packet.sourceDigest, digestPattern)
  assert.match(packet.finalDigest, digestPattern)
  assert.equal(replayDigest(packet), sha256, 'Replay digest mismatch')
  inspectTransactions(packet.transactions)
  assert.ok(Array.isArray(packet.pendingDeletions))
  for (const { profile, key, uid, retainUntil } of packet.pendingDeletions) {
    assert.ok(profile === 'private' || profile === 'asset')
    assertPrivateStorageKey(key)
    assertText(uid)
    assert.ok(typeof retainUntil === 'string' && Number.isFinite(Date.parse(retainUntil)))
  }
  return packet
}

function legacyQuota(doc, quotaKeys) {
  if (!doc)
    return null
  const { legacyQuotaId, ...original } = doc
  assert.equal(doc._id, doc.userId, 'Invalid normalized quota owner')
  const key = quotaKeys.get(doc.userId) ?? doc.userId
  assert.equal(legacyQuotaId ?? doc.userId, key, 'Legacy quota mapping changed')
  return { ...original, _id: key }
}

function finalCollections(tables) {
  function sorted(map) {
    return [...map.values()].sort((a, b) => Buffer.compare(Buffer.from(a._id), Buffer.from(b._id)))
  }
  return { [files]: sorted(tables[files]), [quotas]: sorted(tables[quotas]) }
}

export async function exportReplay(db, baseline, gate) {
  validateSnapshot(baseline)
  assert.equal(gate._id, 'legacy-file-service')
  assert.ok(gate.protocol === 1 && gate.mode === 'frozen' && gate.expiredGeneration === gate.generation, 'Source gate must be frozen and drained')
  assert.match(gate.generation, uuid)
  const quotaKeys = new Map(baseline.snapshot.quotas.map(doc => [doc.userId, doc._id]))
  assert.equal(quotaKeys.size, baseline.snapshot.quotas.length, 'Ambiguous baseline quota mapping')
  assert.ok(baseline.snapshot.quotas.every(q => !Object.hasOwn(q, 'legacyQuotaId')), 'Reserved quota mapping already exists in source')
  const expected = { [files]: new Map(baseline.snapshot.files.map(doc => [doc._id, doc])), [quotas]: new Map(baseline.snapshot.quotas.map(doc => [doc._id, doc])) }

  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL lock_timeout = \'10s\'')
    await db.query('SET LOCAL row_security = off')
    await db.query('SELECT pg_advisory_xact_lock(842709, 1)')
    await db.query('LOCK TABLE file_service.files, file_service.quotas, file_service.changes, file_service.object_deletions IN SHARE MODE')
    const { rows: [control] } = await db.query('SELECT mode,source_digest FROM file_service.control WHERE singleton')
    assert.ok(control?.mode === 'shadow' && control.source_digest === baseline.sha256, 'Frozen target and matching baseline required')
    const { rows } = await db.query('SELECT seq::text AS seq, tx::text AS tx, collection, owner_uid, before_doc, after_doc FROM file_service.changes ORDER BY file_service.changes.seq')
    const groups = new Map()
    for (const event of rows) {
      const { tx, seq, collection, owner_uid: uid } = event
      assert.ok(collection === files || collection === quotas, 'Unsupported replay collection')
      const original = doc => collection === quotas ? legacyQuota(doc, quotaKeys) : doc
      const before = original(event.before_doc)
      const after = original(event.after_doc)
      const key = (before ?? after)?._id
      const change = { seq, collection, key, uid, before, after }
      const changes = groups.get(tx) ?? []
      if (!groups.has(tx))
        groups.set(tx, changes)
      changes.push(change)
    }
    const transactions = [...groups].map(([tx, changes]) => ({ tx, changes }))
    inspectTransactions(transactions)
    for (const { changes } of transactions) {
      for (const { collection, key, before, after } of changes) {
        const map = expected[collection]
        assert.ok(isDeepStrictEqual(map.get(key) ?? null, before), 'Journal before-image differs from previous state')
        if (after === null)
          map.delete(key)
        else
          map.set(key, after)
      }
    }

    // Match every document, including unchanged owners and keys missing from a truncated journal.
    const target = {
      [files]: (await db.query('SELECT source_doc FROM file_service.files ORDER BY source_id COLLATE "C"')).rows.map(r => r.source_doc),
      [quotas]: (await db.query('SELECT source_doc FROM file_service.quotas')).rows.map(r => legacyQuota(r.source_doc, quotaKeys)).sort((a, b) => Buffer.compare(Buffer.from(a._id), Buffer.from(b._id))),
    }
    assert.ok(isDeepStrictEqual(finalCollections(expected), target), 'Journal differs from frozen target')
    await reconcileQuotas(db)
    const { rows: pending } = await db.query('SELECT profile,object_key AS key,owner_uid AS uid,retain_until FROM file_service.object_deletions ORDER BY profile COLLATE "C",object_key COLLATE "C"')
    const packet = {
      format: 1,
      tenant,
      generation: gate.generation,
      sourceDigest: baseline.sha256,
      transactions,
      finalDigest: replayDigest(target),
      pendingDeletions: pending.map(r => ({ profile: r.profile, key: r.key, uid: r.uid, retainUntil: r.retain_until.toISOString() })),
    }
    const envelope = { packet, sha256: replayDigest(packet) }
    validateReplay(envelope)
    return envelope
  }
  finally {
    await db.query('ROLLBACK')
  }
}

async function main() {
  assert.ok(process.argv.length === 4 && process.argv[2] === '--gate' && !process.stdin.isTTY && !process.stdout.isTTY)
  assert.ok(process.env.PGHOST && process.env.PGDATABASE && process.env.PGUSER)
  const { gate } = JSON.parse(readFileSync(process.argv[3], 'utf8'))
  const chunks = []
  for await (const chunk of process.stdin)
    chunks.push(chunk)
  const baseline = JSON.parse(Buffer.concat(chunks))
  const ssl = process.env.PGSSLROOTCERT ? { ca: readFileSync(process.env.PGSSLROOTCERT), rejectUnauthorized: true } : !['127.0.0.1', 'localhost', '::1'].includes(process.env.PGHOST)
  const db = new pg.Client({ ssl, application_name: 'storage-replay-export' })
  await db.connect()
  try {
    process.stdout.write(`${JSON.stringify(await exportReplay(db, baseline, gate))}\n`)
  }
  finally { await db.end() }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => {
    process.stderr.write('File replay export failed. Verify the frozen gate, baseline and complete journal.\n')
    process.exitCode = 1
  })
}
