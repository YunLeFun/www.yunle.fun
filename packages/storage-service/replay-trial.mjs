import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { exportReplay, replayDigest, validateReplay } from './replay-export.mjs'
import { seed } from './seed.mjs'

const uid = 'Legacy.Mixed-UID'
const quota = { _id: '源配额-Key', userId: uid, usedBytes: 7, reservedBytes: 0 }
const file = { _id: 'legacy-FILE', reservationId: 'legacy-FILE', userId: uid, status: 'active', sizeBytes: 7 }
const snapshot = { quotas: [quota], files: [file], memberships: [] }
const baseline = { format: 1, tenant: 'yunlefun-8g7ybcxc7345c490', counts: { quotas: 1, files: 1, memberships: 0 }, sha256: createHash('sha256').update(JSON.stringify(snapshot)).digest('hex'), snapshot }
const generation = '47040fe0-c1cd-44be-92fd-4c4863971b55'
const gate = { _id: 'legacy-file-service', protocol: 1, mode: 'frozen', generation, expiredGeneration: generation }
const options = { host: '127.0.0.1', port: Number(process.env.STORAGE_TRIAL_PORT), user: 'postgres', password: process.env.POSTGRES_PASSWORD }
const restored = process.argv[2] === 'restored'
const database = restored ? 'restored_replay' : 'storage_replay'
const db = new pg.Client({ ...options, database })

async function fixture() {
  await db.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
  await db.query(readFileSync(new URL('./membership-authority.sql', import.meta.url), 'utf8'))
  await seed(db, baseline)
  await db.query('SELECT setval(\'file_service.changes_seq_seq\',9007199254740994)')
  await db.query('UPDATE file_service.control SET membership_source=\'shanghai\',mode=\'writer\'')
  await assert.rejects(exportReplay(db, baseline, gate), /Frozen target/)
  const other = new pg.Client({ ...options, database })
  await other.connect()
  try {
    await db.query('BEGIN')
    await db.query('UPDATE file_service.files SET source_doc=source_doc || \'{"status":"deleted"}\'::jsonb')
    await other.query('INSERT INTO file_service.quotas (source_doc) VALUES ($1)', [{ _id: 'New.Owner', userId: 'New.Owner', usedBytes: 0, reservedBytes: 0 }])
    await db.query('UPDATE file_service.quotas SET source_doc=source_doc || \'{"usedBytes":0}\' WHERE owner_uid=$1', [uid])
    await db.query('COMMIT')
  }
  finally { await other.end() }
  await db.query('BEGIN')
  await db.query('UPDATE file_service.files SET source_doc=source_doc || \'{"fileName":"rolled back"}\'')
  await db.query('ROLLBACK')
  await db.query('INSERT INTO file_service.object_deletions(profile,object_key,owner_uid,retain_until) VALUES (\'private\',$1,$2,\'2026-01-01T00:00:00.123456Z\')', [`user-storage/${uid}/saier/legacy-FILE/stale`, uid])
  await db.query('UPDATE file_service.control SET mode=\'shadow\'')
}

async function main() {
  assert.ok(process.argv.length === 3 && ['prepare', 'restored'].includes(process.argv[2]) && options.port && options.password)
  await db.connect()
  try {
    if (!restored)
      await fixture()
    const output = await exportReplay(db, baseline, gate)
    const packet = validateReplay(output)
    assert.equal(packet.transactions.length, 2)
    const [first, second] = packet.transactions
    assert.deepEqual(first.changes.map(c => c.key), [file._id, quota._id])
    assert.equal(first.changes[0].before.userId, uid)
    assert.equal(first.changes[0].after.status, 'deleted')
    assert.deepEqual(first.changes[1].before, quota)
    assert.equal(first.changes[1].after.usedBytes, 0)
    assert.equal(second.changes[0].before, null)
    assert.equal(second.changes[0].after._id, 'New.Owner')
    assert.ok(BigInt(first.changes[0].seq) > BigInt(Number.MAX_SAFE_INTEGER))
    assert.ok(BigInt(second.changes[0].seq) < BigInt(first.changes[1].seq))
    assert.equal(packet.pendingDeletions[0].uid, uid)
    assert.equal(packet.pendingDeletions[0].retainUntil, '2026-01-01T00:00:00.123456Z')
    assert.equal(packet.finalDigest, replayDigest({ user_storage_files: [first.changes[0].after], user_storage_quotas: [second.changes[0].after, first.changes[1].after] }))
    await assert.rejects(exportReplay(db, baseline, { ...gate, expiredGeneration: null }), /frozen and drained/)
    const damaged = structuredClone(output)
    damaged.packet.transactions[0].changes[1].uid = 'another-owner'
    assert.throws(() => validateReplay(damaged), /digest mismatch/)
    damaged.sha256 = replayDigest(damaged.packet)
    assert.throws(() => validateReplay(damaged), /identity mismatch/)
    if (restored) {
      const temp = mkdtempSync(join(tmpdir(), 'storage-replay-'))
      try {
        const proof = join(temp, 'gate.json')
        writeFileSync(proof, JSON.stringify({ gate }), { mode: 0o600 })
        const stdout = execFileSync(process.execPath, [fileURLToPath(new URL('./replay-export.mjs', import.meta.url)), '--gate', proof], {
          env: { ...process.env, PGHOST: options.host, PGPORT: String(options.port), PGUSER: options.user, PGPASSWORD: options.password, PGDATABASE: database },
          input: JSON.stringify(baseline),
        })
        assert.deepEqual(JSON.parse(stdout), output)
      }
      finally { rmSync(temp, { recursive: true, force: true }) }
      // Damage only this disposable restore, then repair it and retry the export.
      await db.query('UPDATE file_service.changes SET before_doc=before_doc || \'{"usedBytes":8}\' WHERE seq=$1', [first.changes[1].seq])
      await assert.rejects(exportReplay(db, baseline, gate), /before-image/)
      await db.query('UPDATE file_service.changes SET before_doc=before_doc || \'{"usedBytes":7}\' WHERE seq=$1', [first.changes[1].seq])
      await db.query('UPDATE file_service.files SET source_doc=source_doc || \'{"extra":true}\'')
      await assert.rejects(exportReplay(db, baseline, gate), /frozen target/)
      await db.query('UPDATE file_service.files SET source_doc=source_doc - \'extra\'')
      assert.equal((await exportReplay(db, baseline, gate)).sha256, output.sha256)
    }
    process.stdout.write(`${output.sha256}\n`)
  }
  finally { await db.end() }
}

main().catch((error) => {
  const frame = error.stack?.split('\n').find(line => line.match(/replay-(?:trial|export)\.mjs:\d+/))?.match(/replay-(?:trial|export)\.mjs:\d+/)?.[0]
  process.stderr.write(`File journal replay or recovery trial failed (${error.code || error.name}, ${frame || 'dependency'}).\n`)
  process.exitCode = 1
})
