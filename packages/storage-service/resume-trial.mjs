import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import process from 'node:process'
import pg from 'pg'
import { typed } from '../../scripts/file-replay/bson.mjs'
import { gateId } from '../../scripts/file-replay/source.mjs'
import { captureResume, restoreResume, returnPacket, seedResume } from '../../scripts/resume-directory-migrate.mjs'
import { replayDigest } from './replay-export.mjs'
import { sweepResumeBatch } from './resume-purge.mjs'
import { createFileServer } from './service.mjs'

const restored = process.argv[2] === 'restored'
const conn = { host: '127.0.0.1', port: Number(process.env.STORAGE_TRIAL_PORT), database: restored ? 'restored_resume' : 'storage_resume', user: 'postgres', password: process.env.POSTGRES_PASSWORD }
const db = new pg.Client(conn)
const generation = '02c56b13-e48f-4c71-ae64-5b48cc20b830'
const uid = 'test-resume-owner'
const bucket = 'file-trial-1234567890'
const region = 'ap-shanghai'
const membershipReaders = { shanghai: async () => null }
function document(key, state = 'active') {
  const id = `doc_${key.padEnd(16, 'x')}`
  return { _id: id, slotKey: id, userId: uid, recordType: 'web_resume_document', schemaVersion: 1, version: 2, state, name: 'demo.yaml', updatedAt: 1760000000010, validationStatus: 'valid', templateId: 'one', createdAt: 1760000000000, ...(state === 'trashed' ? { purgeAfter: 1000, trashedAt: 10 } : {}) }
}
const content = document('a')
const trash = { ...document('b', 'trashed'), currentReservationId: 'resume_1234567890abcdef' }
const deferred = { ...document('c', 'trashed'), currentReservationId: 'resume_234567890abcdefg' }
const raw = [content, trash, deferred].map(v => typed(v))
const gate = { _id: gateId, protocol: 1, generation, expiredGeneration: generation, mode: 'frozen' }
const source = { documents: structuredClone(raw), mark: null }
const tx = {
  get: async () => typed({ ...gate, ...(source.mark && { resumeReplay: source.mark }) }),
  scan: async () => structuredClone(source.documents),
  async change(_c, id, before, after) {
    assert.deepEqual(source.documents.find(d => d._id === id) || null, before)
    source.documents = source.documents.filter(d => d._id !== id)
    if (after)
      source.documents.push(after)
    source.documents.sort((a, b) => a._id.localeCompare(b._id))
  },
  mark: async (v) => { source.mark = v },
}
async function main() {
  const archive = await captureResume({ read: cb => cb(tx) }, generation, true)
  const asClient = username => new pg.Pool({ ...conn, user: username, max: 3 })
  const api = asClient('resume_trial_api')
  const worker = asClient('resume_trial_worker')
  let server
  await db.connect()
  try {
    if (!restored) {
      await db.query('CREATE ROLE file_service_resume_worker NOLOGIN')
      for (const sql of ['schema.sql', 'membership-authority.sql', 'resume-directory.sql', 'resume-worker.sql'])
        await db.query(readFileSync(new URL(sql, import.meta.url), 'utf8'))
      // Fixture-only passwords are randomly created by the isolated PostgreSQL shell.
      assert.match(conn.password, /^[0-9a-f]{64}$/)
      await db.query(`CREATE ROLE resume_trial_api LOGIN PASSWORD '${conn.password}' IN ROLE file_service_api;
        CREATE ROLE resume_trial_worker LOGIN PASSWORD '${conn.password}' IN ROLE file_service_resume_worker`)
      await db.query('INSERT INTO file_service.control(singleton,source_digest,mode,membership_source) VALUES (true,repeat(\'a\',64),\'shadow\',\'shanghai\')')
      await seedResume(db, archive, false)
      assert.equal((await db.query('SELECT count(*)::int AS n FROM file_service.resume_documents')).rows[0].n, 0)
      await seedResume(db, archive, true)
      await seedResume(db, archive, true, archive)
      await assert.rejects(sweepResumeBatch(worker, { generation, bucket, region, membershipReaders }))
      await db.query('SET ROLE file_service_api')
      await db.query('SELECT set_config(\'yunlefun.file_uid\',$1,false)', [uid])
      for (const statement of [
        'INSERT INTO file_service.resume_documents(source_doc) SELECT source_doc FROM file_service.resume_documents LIMIT 0',
        'UPDATE file_service.resume_documents SET source_doc=source_doc',
        'DELETE FROM file_service.resume_documents',
      ]) {
        await assert.rejects(db.query(statement), /Resume directory writes are fenced/)
      }
      await db.query('RESET ROLE')
      const token = 'synthetic-test-web-resume-credential'
      const delegate = 'synthetic-local-file-read-delegate-credential'
      server = createFileServer({ pool: api, directoryToken: token, resumeToken: delegate, identity: async (request) => {
        assert.equal(request.action, 'invokeForWebResume')
        assert.equal(request.serviceToken, delegate)
        return request.userId
      }, providers: {}, membershipReaders })
      server.listen(0, '127.0.0.1')
      await once(server, 'listening')
      async function call(request, userId = uid, serviceToken = token) {
        const r = await fetch(`http://127.0.0.1:${server.address().port}/v1/resume-documents`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'resumeDirectory', userId, serviceToken, request }) })
        return { status: r.status, body: await r.json() }
      }
      assert.equal((await call({ op: 'get', id: content._id }, uid, delegate)).status, 403)
      assert.deepEqual((await call({ op: 'get', id: content._id }, 'different')).body.rows, [])
      assert.equal((await call({ op: 'list', state: 'trashed' })).body.rows.length, 2)
      assert.equal((await call({ op: 'reservation', field: 'current', id: trash.currentReservationId })).body.rows[0].doc._id, trash._id)
      const [{ rev }] = (await call({ op: 'get', id: content._id })).body.rows
      const { _id, ...data } = content
      const edit = { op: 'commit', reads: [{ id: _id, rev }], write: { type: 'update', id: _id, data: { ...data, name: 'changed.yaml', version: 3 } } }
      assert.notEqual((await call(edit)).status, 200)
      await db.query('UPDATE file_service.resume_control SET private_bucket=$1,private_region=$2', [bucket, region])
      await db.query('UPDATE file_service.control SET mode=\'writer\'; UPDATE file_service.resume_control SET mode=\'writer\'')
      await db.query('SET ROLE file_service_api')
      assert.equal((await db.query('UPDATE file_service.resume_documents SET source_doc=source_doc WHERE false')).rowCount, 0)
      await db.query('RESET ROLE')
      const edits = await Promise.all([call(edit), call(edit)])
      assert.deepEqual(edits.map(x => x.status).sort(), [200, 409])
      const other = document('d')
      const { _id: otherId, ...otherData } = other
      assert.equal((await call({ op: 'commit', reads: [], write: { id: otherId, type: 'set', data: otherData } })).status, 200)
      assert.equal((await call({ op: 'commit', reads: [], write: { id: otherId, type: 'set', data: otherData } })).status, 409)
      assert.equal((await call({ op: 'commit', reads: [], write: { id: otherId, type: 'update', data: otherData } })).status, 400)
      await db.query('INSERT INTO file_service.quotas(source_doc) VALUES($1)', [{ _id: uid, userId: uid, usedBytes: 18, reservedBytes: 0, version: 1 }])
      for (const [d, app] of [[trash, 'web-resume'], [deferred, 'other-app']]) {
        const key = `user-storage/${uid}/${app}/${d.currentReservationId}/fixture.yml`
        await db.query('INSERT INTO file_service.files(source_doc) VALUES($1)', [{ _id: d.currentReservationId, userId: uid, appId: app, kind: 'resume', slotKey: d._id, status: 'active', reservationId: d.currentReservationId, sizeBytes: 9, storageKey: key, storageBucket: bucket, storageRegion: region, objectKey: key, fileId: `cos://${bucket}/${key}` }])
      }
      await assert.rejects(sweepResumeBatch(api, { generation, bucket, region }))
      await assert.rejects(sweepResumeBatch(worker, { generation: '12c56b13-e48f-4c71-ae64-5b48cc20b830', bucket, region }))
      const executable = await worker.query(`SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
        WHERE n.nspname='file_service' AND has_function_privilege(current_user,p.oid,'execute') ORDER BY 1`)
      assert.deepEqual(executable.rows.map(r => r.proname), ['claim_resume_purge', 'finish_resume_purge'])
      await assert.rejects(worker.query('SELECT * FROM file_service.resume_documents'), /permission denied/)
      await assert.rejects(worker.query('UPDATE file_service.files SET source_doc=\'{}\''), /permission denied/)
      assert.equal((await worker.query('SELECT file_service.finish_resume_purge($1,$2) AS result', [generation, generation])).rows[0].result, 'expired')
      const lost = (await worker.query('SELECT * FROM file_service.claim_resume_purge($1)', [generation])).rows[0]
      assert.ok(lost.attempt)
      await db.query('UPDATE file_service.resume_documents SET source_doc=source_doc || \'{"purgeLeaseExpiresAt":1}\'::jsonb WHERE source_doc->>\'purgeAttemptId\'=$1', [lost.attempt])
      assert.equal((await worker.query('SELECT file_service.finish_resume_purge($1,$2) AS result', [generation, lost.attempt])).rows[0].result, 'expired')
      const config = { generation }
      const a = await Promise.all([sweepResumeBatch(worker, config), sweepResumeBatch(worker, config)])
      assert.equal(a[0].purged + a[1].purged, 1)
      assert.equal(a[0].errors + a[1].errors, 1)
      assert.equal((await sweepResumeBatch(worker, config)).scanned, 0)
      assert.equal((await db.query('SELECT count(*)::int AS n FROM file_service.object_deletions')).rows[0].n, 1)
      assert.equal((await db.query('SELECT source_doc FROM file_service.quotas')).rows[0].source_doc.usedBytes, 9)
      assert.equal((await call({ op: 'get', id: trash._id })).body.rows.length, 0)
      assert.equal((await call({ op: 'get', id: deferred._id })).body.rows[0].doc.state, 'purging')
      await db.query('UPDATE file_service.control SET mode=\'shadow\'; UPDATE file_service.resume_control SET mode=\'shadow\'')
    }
    assert.equal((await db.query('SELECT count(*)::int AS n FROM file_service.object_deletions WHERE owner_uid=$1', [uid])).rows[0].n, 1)
    assert.equal((await db.query('SELECT source_doc FROM file_service.quotas')).rows[0].source_doc.usedBytes, 9)
    assert.deepEqual((await db.query('SELECT status FROM file_service.files ORDER BY id')).rows.map(r => r.status).sort(), ['active', 'deleted'])
    const packet = await returnPacket(db, archive)
    const store = { read: cb => cb(tx), write: cb => cb(tx) }
    await restoreResume(store, packet, packet.sha256, false)
    await restoreResume(store, packet, packet.sha256, true)
    await restoreResume(store, packet, packet.sha256, true)
    assert.equal(source.documents.length, 3)
    assert.ok(!source.documents.some(d => d._id === trash._id))
    const changed = source.documents.find(d => d._id === content._id)
    assert.deepEqual(changed.updatedAt, raw[0].updatedAt)
    assert.equal(changed.name, 'changed.yaml')
    process.stdout.write(`${replayDigest(packet)}\n`)
  }
  finally {
    if (server)
      await new Promise(resolve => server.close(resolve))
    await Promise.all([api.end(), worker.end(), db.end()])
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
