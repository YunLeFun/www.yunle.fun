import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual as equal } from 'node:util'
import { replayDigest } from '../packages/storage-service/replay-export.mjs'
import { plain, typed } from './file-replay/bson.mjs'
import { connection } from './file-replay/cloudbase.mjs'
import { control, gateId, tenant } from './file-replay/source.mjs'

const collection = 'web_resume_documents'
const revision = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/
function frozen(gate, generation) {
  assert.ok(gate?.mode === 'frozen' && gate.generation === generation && gate.expiredGeneration === generation && revision.test(generation), 'Expected the drained source generation')
}
function archive(raw, generation, frozenSource) {
  assert.ok(revision.test(generation) && typeof frozenSource === 'boolean')
  const packet = { tenant, collection, generation, frozenSource, raw }
  return { packet, sha256: replayDigest(packet) }
}
function verified(input) {
  const p = input.packet
  assert.ok(p.tenant === tenant && p.collection === collection && revision.test(p.generation) && typeof p.frozenSource === 'boolean' && replayDigest(p) === input.sha256)
  const docs = p.raw.map(plain)
  assert.equal(new Set(docs.map(d => d._id)).size, docs.length)
  for (const d of docs)
    assert.ok(d.recordType === 'web_resume_document' && d.schemaVersion === 1 && typeof d.userId === 'string' && d._id === d.slotKey && /^doc_[\w-]{16,60}$/.test(d._id))
  return docs
}
export async function captureResume(source, generation, frozenSource) {
  const read = () => source.read(async (tx) => {
    if (frozenSource)
      frozen(plain(await tx.get(control, gateId)), generation)
    return await tx.scan(collection)
  })
  const rows = await read()
  assert.deepEqual(await read(), rows, 'Resume source changed during snapshot')
  const result = archive(rows, generation, frozenSource)
  verified(result)
  return result
}
export async function seedResume(db, input, apply, previous) {
  const docs = verified(input)
  await db.query('BEGIN')
  try {
    await db.query('SELECT pg_advisory_xact_lock(842709,1)')
    const { rows: [state] } = await db.query('SELECT * FROM file_service.resume_control WHERE singleton')
    const { rows: [files] } = await db.query('SELECT mode FROM file_service.control WHERE singleton')
    assert.equal(files?.mode, 'shadow')
    assert.ok(!state || state.mode === 'shadow')
    const { rows: [journal] } = await db.query('SELECT EXISTS(SELECT FROM file_service.resume_changes) AS has')
    assert.ok(!journal.has, 'Cannot replace resume writer history')
    const current = (await db.query('SELECT source_doc FROM file_service.resume_documents ORDER BY id COLLATE "C"')).rows.map(r => r.source_doc)
    if (state) {
      assert.ok(previous && previous.sha256 === state.source_digest && previous.packet.generation === state.generation, 'Supply the verified prior imported archive')
      assert.deepEqual(current, verified(previous), 'Resume shadow differs from previous source')
    }
    else { assert.equal(current.length, 0) }
    await db.query('DELETE FROM file_service.resume_documents')
    for (const d of docs)
      await db.query('INSERT INTO file_service.resume_documents(source_doc) VALUES ($1)', [d])
    await db.query(`INSERT INTO file_service.resume_control(singleton,mode,source_digest,generation,frozen_source) VALUES(true,'shadow',$1,$2,$3)
      ON CONFLICT(singleton) DO UPDATE SET source_digest=excluded.source_digest,generation=excluded.generation,frozen_source=excluded.frozen_source`, [input.sha256, input.packet.generation, input.packet.frozenSource])
    const result = (await db.query('SELECT source_doc FROM file_service.resume_documents ORDER BY id COLLATE "C"')).rows.map(r => r.source_doc)
    assert.deepEqual(result, docs)
    await db.query(apply ? 'COMMIT' : 'ROLLBACK')
    return { rows: docs.length, digest: input.sha256, applied: apply }
  }
  catch (e) {
    await db.query('ROLLBACK')
    throw e
  }
}
export async function returnPacket(db, input) {
  const base = verified(input)
  assert.ok(input.packet.frozenSource)
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  try {
    const { rows: [state] } = await db.query('SELECT mode,generation,source_digest FROM file_service.resume_control WHERE singleton')
    assert.ok(state.mode === 'shadow' && state.generation === input.packet.generation && state.source_digest === input.sha256)
    assert.equal((await db.query('SELECT mode FROM file_service.control WHERE singleton')).rows[0].mode, 'shadow')
    const before = new Map(input.packet.raw.map(d => [d._id, d]))
    const replayed = new Map(base.map(d => [d._id, d]))
    for (const r of (await db.query('SELECT before_doc,after_doc FROM file_service.resume_changes ORDER BY seq')).rows) {
      const id = (r.before_doc || r.after_doc)._id
      assert.deepEqual(replayed.get(id) || null, r.before_doc)
      if (r.after_doc)
        replayed.set(id, r.after_doc)
      else
        replayed.delete(id)
    }
    const target = (await db.query('SELECT source_doc FROM file_service.resume_documents ORDER BY id COLLATE "C"')).rows.map(r => r.source_doc)
    assert.equal(target.length, replayed.size)
    for (const d of target)
      assert.deepEqual(replayed.get(d._id), d)
    const after = target.map(d => typed(d, before.get(d._id)))
    const packet = { baseline: input, after }
    await db.query('COMMIT')
    return { packet, sha256: replayDigest(packet) }
  }
  catch (e) {
    await db.query('ROLLBACK')
    throw e
  }
}
export async function restoreResume(source, envelope, expectedDigest, apply) {
  const { packet, sha256 } = envelope
  assert.equal(replayDigest(packet), sha256)
  assert.equal(sha256, expectedDigest)
  verified(packet.baseline)
  const { generation, raw, frozenSource } = packet.baseline.packet
  assert.ok(frozenSource)
  const after = packet.after
  verified(archive(after, generation, true))
  if (apply) {
    // Persist the intent first. A capacity error or interrupted source commit
    // must leave the actual legacy reopen tool fenced until this packet resumes.
    await source.write(async (tx) => {
      const gate = plain(await tx.get(control, gateId))
      frozen(gate, generation)
      if (gate.resumeReplay?.generation === generation) {
        assert.ok(gate.resumeReplay.digest === sha256 && ['applying', 'verified'].includes(gate.resumeReplay.status))
        return
      }
      assert.deepEqual(await tx.scan(collection), raw)
      await tx.mark({ generation, digest: sha256, status: 'applying' })
    })
  }
  const transact = apply ? source.write : source.read
  return transact(async (tx) => {
    const gate = plain(await tx.get(control, gateId))
    frozen(gate, generation)
    const current = await tx.scan(collection)
    if (gate.resumeReplay?.generation === generation)
      assert.equal(gate.resumeReplay.digest, sha256)
    if (gate.resumeReplay?.generation === generation && gate.resumeReplay.status === 'verified') {
      assert.ok(equal(current, after))
      return { verified: true, rows: after.length }
    }
    assert.deepEqual(current, raw, 'Source resume records changed')
    if (!apply)
      return { rows: after.length, verified: false }
    const old = new Map(raw.map(d => [d._id, d]))
    const target = new Map(after.map(d => [d._id, d]))
    for (const id of new Set([...old.keys(), ...target.keys()])) {
      const a = old.get(id) ?? null
      const b = target.get(id) ?? null
      if (!equal(a, b))
        await tx.change(collection, id, a, b)
    }
    assert.deepEqual(await tx.scan(collection), after)
    await tx.mark({ generation, digest: sha256, status: 'verified' })
    return { rows: after.length, verified: true }
  })
}
async function main() {
  const [action, arg, prior] = process.argv.slice(2)
  const quietJson = (v) => {
    assert.ok(!process.stdout.isTTY)
    process.stdout.write(`${JSON.stringify(v)}\n`)
  }
  if (action === '--capture' || action === '--capture-shadow') {
    assert.ok(process.argv.length === 4 && revision.test(arg))
    return quietJson(await captureResume(connection([collection], 'resumeReplay'), arg, action === '--capture'))
  }
  assert.ok(!process.stdin.isTTY)
  const input = JSON.parse(readFileSync(0, 'utf8'))
  const restore = action === '--restore-plan' || action === '--restore-apply'
  assert.ok(restore ? process.argv.length === 4 : ['--seed-plan', '--seed-apply', '--return'].includes(action) && !prior && (!arg || action !== '--return'))
  const { Client } = createRequire(new URL('../packages/storage-service/package.json', import.meta.url))('pg')
  assert.ok(process.env.PGHOST && process.env.PGDATABASE && process.env.PGUSER)
  const db = new Client()
  await db.connect()
  try {
    if (restore) {
      // Control transitions take the exclusive counterpart. Keep the transaction
      // snapshot and CloudBase commit within one continuous database session lock.
      await db.query('SELECT pg_advisory_lock_shared(842709,1)')
      assert.deepEqual(await returnPacket(db, input.packet.baseline), input, 'Native directory has changed since export')
      console.log(await restoreResume(connection([collection], 'resumeReplay'), input, arg, action === '--restore-apply'))
    }
    else if (action === '--return') {
      quietJson(await returnPacket(db, input))
    }
    else {
      console.log(await seedResume(db, input, action === '--seed-apply', arg ? JSON.parse(readFileSync(arg, 'utf8')) : undefined))
    }
  }
  finally { await db.end() }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => {
    console.error('Resume directory migration failed. Check fencing, archives and source state.')
    process.exitCode = 1
  })
}
