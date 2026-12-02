import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { createHash, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import process from 'node:process'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import pg from 'pg'
import { createIdentity } from './auth.mjs'
import { membershipFixture, trialMembership } from './membership-trial.mjs'
import { membershipReader } from './membership.mjs'
import { drainDeletion } from './postgres.mjs'
import { createProviders } from './providers.mjs'
import { seed } from './seed.mjs'
import { createFileServer } from './service.mjs'

const uid = `storage-trial-${randomBytes(10).toString('hex')}`
const other = `${uid}-other`
const hash = value => createHash('sha256').update(value).digest('hex')
const audience = 'https://files.yunle.fun'
const application = 'storage-trial-web'
const trialTtl = 90

function memoryStorage() {
  const objects = new Map()
  const fakeUrl = key => `https://private.example/${key}`
  const store = {
    bucket: 'trial-private',
    region: 'trial-region',
    createUploadUrl: async key => ({ method: 'PUT', url: fakeUrl(key), headers: {} }),
    createDownloadUrl: async key => ({ url: fakeUrl(key) }),
    headObject: async (key) => {
      const body = objects.get(key)
      return { sizeBytes: body.length, contentType: key.endsWith('.yaml') ? 'application/yaml' : 'application/json', etag: hash(body) }
    },
    getObject: async key => objects.get(key),
    deleteObject: async key => objects.delete(key),
    describeObject: key => ({ fileId: `cos://trial/${key}`, objectKey: key, storageProvider: 'cos' }),
  }
  return { objects, store }
}

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`))
  })
}

async function trialRefresh(admin, input) {
  const owner = `${uid}-refresh`
  const quota = { _id: `${owner}-original-quota`, userId: owner, usedBytes: 0, reservedBytes: 0 }
  const member = { _id: owner, level: 1 }
  const file = { _id: `${owner}-kept`, reservationId: 'kept', userId: owner, status: 'expired' }
  function packet(files, membership, q = quota) {
    const snapshot = {
      quotas: [...input.snapshot.quotas, q],
      files: [...input.snapshot.files, ...files],
      memberships: [...input.snapshot.memberships, membership],
    }
    const counts = Object.fromEntries(Object.entries(snapshot).map(([key, value]) => [key, value.length]))
    return { ...input, counts, snapshot, sha256: hash(JSON.stringify(snapshot)) }
  }
  const first = packet([file, { ...file, _id: `${owner}-removed`, reservationId: 'gone' }], member)
  const final = packet([{ ...file, fileName: 'updated' }, { ...file, _id: `${owner}-new`, reservationId: 'new' }], { ...member, level: 2 })
  const fileIds = async () => new Map((await admin.query('SELECT source_id,id FROM file_service.files WHERE owner_uid=$1', [owner])).rows.map(r => [r.source_id, r.id]))
  await seed(admin, first)
  const originalIds = await fileIds()
  const { plan } = await seed(admin, final, 'plan')
  assert.match(plan, /^[a-f0-9]{64}$/)
  assert.deepEqual(await fileIds(), originalIds)
  await assert.rejects(seed(admin, final), /different snapshot/)
  await assert.rejects(seed(admin, packet([{ ...file, status: 'active' }], member), 'plan'), /accounted file size/)
  await assert.rejects(seed(admin, packet([file], member), plan), /changed since rehearsal/)
  await assert.rejects(seed(admin, packet([file], member, { ...quota, usedBytes: 9 }), 'plan'), /quota mismatch/)
  await admin.query('UPDATE file_service.memberships SET source_doc=$2 WHERE owner_uid=$1', [owner, { ...member, level: 3 }])
  await assert.rejects(seed(admin, final, plan), /changed since rehearsal/)
  await assert.rejects(seed(admin, first, 'plan'), /disagree/)
  await admin.query('UPDATE file_service.memberships SET source_doc=$2 WHERE owner_uid=$1', [owner, member])
  await admin.query(`INSERT INTO file_service.object_deletions(profile,object_key,owner_uid,retain_until)
    VALUES('private',$1,$2,now())`, [`user-storage/${owner}/old`, owner])
  await assert.rejects(seed(admin, final, plan), /pending object deletions/)
  await admin.query('DELETE FROM file_service.object_deletions WHERE owner_uid=$1', [owner])
  assert.equal((await seed(admin, final, plan)).refreshed, true)
  assert.equal((await seed(admin, final, plan)).current, true)
  const ids = await fileIds()
  assert.equal(ids.get(file._id), originalIds.get(file._id))
  assert.equal(ids.has(`${owner}-removed`), false)
  assert.match(ids.get(`${owner}-new`), /^[a-f0-9]{8}-[a-f0-9]{4}-7/)
  const { plan: reset } = await seed(admin, input, 'plan')
  await seed(admin, input, reset)
}

async function main() {
  const live = process.argv.includes('--live-cos')
  const fromStdin = process.argv.includes('--snapshot')
  const args = process.argv.slice(2)
  assert.ok(args.every(a => ['--live-cos', '--snapshot'].includes(a)))
  if (live)
    assert.ok(process.env.COS_SESSION_FILE && process.env.PRIVATE_COS_BUCKET && process.env.PRIVATE_COS_REGION)
  const local = { database: 'storage_trial', host: '127.0.0.1', port: Number(process.env.STORAGE_TRIAL_PORT) }
  assert.ok(local.port && process.env.POSTGRES_PASSWORD)
  const admin = new pg.Client({ ...local, user: 'postgres', password: process.env.POSTGRES_PASSWORD })
  const password = randomBytes(24).toString('hex')
  const api = new pg.Pool({ ...local, user: 'trial_files_api', password })
  const gc = new pg.Pool({ ...local, user: 'trial_files_gc', password })
  const mem = memoryStorage()
  // The COS drill confines both profiles to one private bucket under its random UID.
  const cosConfig = { privateBucket: process.env.PRIVATE_COS_BUCKET, assetBucket: process.env.PRIVATE_COS_BUCKET, region: process.env.PRIVATE_COS_REGION, uploadTtl: trialTtl, downloadTtl: trialTtl }
  const providers = live ? createProviders({ ...cosConfig, sessionFile: process.env.COS_SESSION_FILE }) : { stores: { private: mem.store }, check: async () => {} }
  const gcProviders = live && process.env.COS_GC_SESSION_FILE ? createProviders({ ...cosConfig, sessionFile: process.env.COS_GC_SESSION_FILE }) : providers
  const touched = new Set()
  const statusSecret = randomBytes(32).toString('hex')
  const { privateKey, publicKey } = await generateKeyPair('EdDSA')
  const jwk = { ...await exportJWK(publicKey), alg: 'EdDSA', kid: 'trial' }
  let active = true
  let statusAvailable = true
  const membership = membershipFixture()
  const authority = createServer(async (req, res) => {
    if (req.url === '/membership' || req.url === '/native-membership')
      return membership.handle(req, res)
    if (req.url === '/jwks')
      return res.writeHead(200).end(JSON.stringify({ keys: [jwk] }))
    if (req.url !== '/internal/account-status' || req.headers.authorization !== `Bearer ${statusSecret}`)
      return res.writeHead(401).end()
    const body = []
    for await (const b of req)
      body.push(b)
    const { uid: subject, clientId } = JSON.parse(Buffer.concat(body))
    res.writeHead(statusAvailable ? 200 : 503).end(JSON.stringify({ uid: subject, clientId, active }))
  })
  const issuer = await listen(authority)
  const driveToken = randomBytes(32).toString('hex')
  const resumeToken = randomBytes(32).toString('hex')
  const resumeWriterToken = randomBytes(32).toString('hex')
  const driveWriterToken = randomBytes(32).toString('hex')
  const identity = createIdentity({ issuer, audience, clients: [application], statusUrl: `${issuer}/internal/account-status`, statusSecret, resumeToken, driveToken })
  const membershipReaders = {
    shanghai: membershipReader('shanghai', `${issuer}/membership`, membership.token),
    native: membershipReader('native', `${issuer}/native-membership`, membership.token),
  }
  const server = createFileServer({ pool: api, identity, membershipReaders, providers: providers.stores, uploadTtl: trialTtl, driveToken, resumeToken, resumeWriterToken, driveWriterToken, webOrigins: ['https://web.example'] })
  const origin = await listen(server)
  const token = async (sub, scope = 'files:read files:write', aud = audience) => new SignJWT({ scope, azp: application, client_id: application }).setProtectedHeader({ alg: 'EdDSA', typ: 'at+jwt', kid: 'trial' }).setIssuer(issuer).setAudience(aud).setSubject(sub).setIssuedAt().setExpirationTime('4m').sign(privateKey)
  const bearer = await token(uid)
  async function request(action, input = {}, auth = bearer, expected = 200) {
    const r = await fetch(`${origin}/v1/storage`, { method: 'POST', headers: { 'content-type': 'application/json', 'authorization': `Bearer ${auth}` }, body: JSON.stringify({ ...input, action }) })
    assert.equal(r.status, expected, `${action} HTTP ${r.status} expected ${expected}`)
    return r.json()
  }
  const content = Buffer.from('{"storage":"trial"}')
  const reservation = (sizeBytes = content.length) => ({ sizeBytes, appId: 'saier', kind: 'project', contentType: 'application/json', fileName: 'trial.json' })
  async function upload(result, bytes) {
    const key = result.file.storageKey
    assert.ok(key.startsWith(`user-storage/${uid}/`))
    touched.add(key)
    if (!live) {
      mem.objects.set(key, bytes)
      return
    }
    const { url, headers, method } = result.upload
    assert.equal(headers['x-cos-forbid-overwrite'], 'true')
    const put = () => fetch(url, { method, headers, body: bytes, redirect: 'error' })
    assert.equal((await put()).status, 200)
    assert.equal((await put()).status, 409)
  }
  await admin.connect()
  try {
    await providers.check()
    if (gcProviders !== providers)
      await gcProviders.check()
    await admin.query(readFileSync(new URL('./roles.sql', import.meta.url), 'utf8'))
    await admin.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
    await admin.query(readFileSync(new URL('./membership-authority.sql', import.meta.url), 'utf8'))
    await admin.query(`CREATE ROLE trial_files_api LOGIN PASSWORD '${password}'; GRANT file_service_api TO trial_files_api;
      CREATE ROLE trial_files_gc LOGIN PASSWORD '${password}'; GRANT file_service_gc TO trial_files_gc`)
    let input
    if (fromStdin) {
      const chunks = []
      for await (const chunk of process.stdin)
        chunks.push(chunk)
      input = JSON.parse(Buffer.concat(chunks))
    }
    else {
      const snapshot = { quotas: [], files: [], memberships: [{ _id: uid, level: 'frozen', expireAt: Date.now() + 86400000 }] }
      input = { format: 1, tenant: 'yunlefun-8g7ybcxc7345c490', counts: { quotas: 0, files: 0, memberships: 1 }, sha256: hash(JSON.stringify(snapshot)), snapshot }
    }
    await trialRefresh(admin, input)
    assert.equal(await seed(admin, input), false)
    const shadowQuota = await request('getStorageQuota')
    assert.equal(shadowQuota.usedBytes, 0)
    if (!fromStdin)
      assert.equal(shadowQuota.membership.level, 'frozen')
    assert.equal((await admin.query('SELECT count(*)::int n FROM file_service.quotas WHERE owner_uid=$1', [uid])).rows[0].n, 0)
    if (!live) {
      const owner = `${uid}-legacy`
      const id = 'legacy_asset_1234567'
      const asset = { _id: id, userId: owner, reservationId: id, appId: 'drive', kind: 'asset', status: 'active', fileName: 'legacy.png', contentType: 'image/png', sizeBytes: 7, storageKey: `user-storage/${owner}/drive/${id}/legacy.png.accepted`, storageBucket: mem.store.bucket, storageRegion: mem.store.region }
      await admin.query('INSERT INTO file_service.quotas (source_doc) VALUES ($1)', [{ _id: owner, userId: owner, usedBytes: 7, reservedBytes: 0 }])
      await admin.query('INSERT INTO file_service.files (source_doc) VALUES ($1)', [asset])
      const historical = { appId: 'drive', serviceToken: driveToken, userId: owner, operation: 'downloadStorageFile', payload: { reservationId: id, storageBucket: 'ignored' } }
      const reply = await request('invokeForDriveAsset', historical, '')
      assert.equal(reply.downloadUrl, `https://private.example/${asset.storageKey}`)
      providers.stores.asset = { ...mem.store, createDownloadUrl: async key => ({ url: `https://asset.example/${key}` }) }
      try {
        const shared = await request('invokeForDriveAsset', historical, '')
        assert.equal(shared.downloadUrl, `https://asset.example/${asset.storageKey}`)
      }
      finally { delete providers.stores.asset }
      await admin.query('UPDATE file_service.files SET source_doc=source_doc || $1::jsonb WHERE source_id=$2', [{ storageBucket: 'unknown' }, id])
      await request('invokeForDriveAsset', historical, '', 503)
    }
    await request('reserveStorageUpload', reservation(), bearer, 503)
    assert.equal(await drainDeletion(gc, gcProviders.stores), false)
    await assert.rejects(admin.query('UPDATE file_service.control SET mode=\'writer\''), { code: '23514' })
    await admin.query('UPDATE file_service.control SET membership_source=\'shanghai\',mode=\'writer\'')
    if (!live)
      await trialMembership({ admin, api, uid, request, token, authorityUrl: issuer, membership, reservation })
    await assert.rejects(seed(admin, input, 'plan'), /initialized shadow/)
    await request('listStorageFiles', {}, await token(uid, 'files:read', 'https://todo-api.yunle.fun'), 401)
    await request('reserveStorageUpload', reservation(), await token(uid, 'files:read'), 403)
    active = false
    await request('getStorageQuota', {}, bearer, 403)
    active = true
    statusAvailable = false
    await request('getStorageQuota', {}, bearer, 503)
    statusAvailable = true
    if (!providers.stores.asset) {
      // Historical assets remain readable with only the ordinary provider; new uploads require the asset bucket.
      await request('invokeForDriveAsset', { appId: 'drive', serviceToken: driveWriterToken, userId: uid, operation: 'reserveStorageUpload', payload: { fileName: 'new.png', contentType: 'image/png', sha256: '0'.repeat(64), sizeBytes: 7 } }, '', 503)
      assert.equal((await request('getStorageQuota')).reservedBytes, 0)
    }
    const file = await request('reserveStorageUpload', { ...reservation(), userId: other })
    const reservationId = file.file.reservationId
    assert.equal(reservationId[14], '7')
    assert.equal(file.file.userId, uid)
    const retries = await Promise.all(Array.from({ length: 3 }, () => request('reserveStorageUpload', { ...reservation(), reservationId })))
    assert.ok(retries.every(r => r.deduped && r.quota.reservedBytes === content.length))
    await upload(file, content)
    const commits = await Promise.all([request('finalizeStorageUpload', { reservationId }), request('finalizeStorageUpload', { reservationId })])
    assert.ok(commits.every(r => r.quota.usedBytes === content.length && r.quota.reservedBytes === 0))
    const rename = { reservationId, appId: 'saier', kind: 'project', fileName: 'edited.saier.project.json' }
    await request('renameStorageFile', rename, await token(other), 400)
    await request('renameStorageFile', rename, await token(uid, 'files:read'), 403)
    const renamed = await request('renameStorageFile', rename)
    assert.equal(renamed.file.fileName, rename.fileName)
    assert.equal(renamed.file.fileId, commits[0].file.fileId)
    assert.equal(renamed.file.storageKey, file.file.storageKey)
    assert.deepEqual((await request('renameStorageFile', rename)).file, renamed.file)
    const download = await request('downloadStorageFile', { reservationId })
    if (live) {
      const data = await fetch(download.downloadUrl, { redirect: 'error' })
      assert.equal(data.status, 200)
      assert.ok(Buffer.from(await data.arrayBuffer()).equals(content))
    }
    await request('downloadStorageFile', { reservationId, userId: uid }, await token(other), 400)
    await request('invokeForWebResume', { appId: 'web-resume', serviceToken: resumeToken, userId: uid, operation: 'downloadStorageFile', payload: { reservationId } }, '', 400)
    const deleted = await request('deleteStorageFile', { reservationId })
    assert.equal(deleted.quota.usedBytes, 0)
    assert.equal((await request('deleteStorageFile', { reservationId })).deduped, true)
    await request('downloadStorageFile', { reservationId }, bearer, 400)
    for (const [appId, action, serviceToken] of [['drive', 'invokeForDriveAsset', driveToken], ['web-resume', 'invokeForWebResume', resumeToken]]) {
      await request(action, { appId, operation: 'deleteStorageFile', payload: {}, userId: uid, serviceToken }, '', 403)
      await request(action, { appId, operation: 'getStorageQuota', payload: {}, userId: uid, serviceToken }, '', 200)
    }
    const delegated = (appId, operation, payload, expected = 200) => request(appId === 'drive' ? 'invokeForDriveAsset' : 'invokeForWebResume', { appId, operation, payload, userId: uid, serviceToken: appId === 'drive' ? driveWriterToken : resumeWriterToken }, '', expected)
    const yaml = Buffer.from('title: storage trial\n')
    const resume = await delegated('web-resume', 'reserveStorageUpload', { fileName: 'trial.resume.yaml', slotKey: 'doc_abcdefghijklmnop', sizeBytes: yaml.length, sha256: hash(yaml) })
    await upload(resume, yaml)
    const resumeRef = { reservationId: resume.file.reservationId }
    assert.equal((await delegated('web-resume', 'finalizeStorageUpload', resumeRef)).file.sha256, hash(yaml))
    const resumeDownload = await delegated('web-resume', 'downloadStorageFile', resumeRef)
    assert.ok(resumeDownload.downloadUrl)
    await delegated('web-resume', 'deleteStorageFile', resumeRef)
    if (live) {
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aVxkAAAAASUVORK5CYII=', 'base64')
      const asset = await delegated('drive', 'reserveStorageUpload', { fileName: '试验 图.png', contentType: 'image/png', sizeBytes: png.length, sha256: hash(png) })
      await upload(asset, png)
      touched.add(`${asset.file.storageKey}.accepted`)
      const assetRef = { reservationId: asset.file.reservationId }
      // Simulate a successful COS copy followed by a lost SQL transaction.
      const head = await providers.stores.asset.headObject(asset.file.storageKey)
      assert.equal((await providers.stores.asset.acceptAsset(asset.file.storageKey, head)).sha256, hash(png))
      const accepted = (await delegated('drive', 'finalizeStorageUpload', assetRef)).file
      assert.equal(accepted.sha256, hash(png))
      assert.equal(accepted.width, 1)
      await request('downloadStorageFile', assetRef, bearer, 400)
      const image = await fetch((await delegated('drive', 'downloadStorageFile', assetRef)).downloadUrl, { redirect: 'error' })
      assert.equal(image.status, 200)
      assert.ok(Buffer.from(await image.arrayBuffer()).equals(png))
      await delegated('drive', 'deleteStorageFile', assetRef)
    }
    const bad = await request('reserveStorageUpload', reservation(1))
    await upload(bad, content)
    await request('finalizeStorageUpload', { reservationId: bad.file.reservationId }, bearer, 400)
    assert.equal((await request('getStorageQuota')).reservedBytes, 0)
    const large = reservation(80 * 1024 * 1024)
    const settled = await Promise.allSettled([request('reserveStorageUpload', large), request('reserveStorageUpload', large)])
    const successful = settled.filter(r => r.status === 'fulfilled')
    assert.equal(successful.length, 1)
    assert.equal((await request('getStorageQuota')).reservedBytes, large.sizeBytes)
    await request('deleteStorageFile', { reservationId: successful[0].value.file.reservationId })
    const queue = (await admin.query('SELECT object_key,owner_uid FROM file_service.object_deletions')).rows
    assert.ok(queue.length >= 2 && queue.every(row => row.owner_uid === uid && row.object_key.startsWith(`user-storage/${uid}/`)))
    await assert.rejects(gc.query('SELECT source_doc FROM file_service.files'), { code: '42501' })
    assert.equal((await api.query('SELECT * FROM file_service.files')).rowCount, 0)
    await assert.rejects(api.query('UPDATE file_service.control SET mode=\'shadow\''), { code: '42501' })
    await admin.query('UPDATE file_service.control SET mode=\'shadow\'')
    assert.equal(await drainDeletion(gc, gcProviders.stores), false)
    await request('deleteStorageFile', { reservationId }, bearer, 503)
    await admin.query('UPDATE file_service.control SET mode=\'writer\'')
    let cleaned = 0
    while (await drainDeletion(gc, gcProviders.stores))
      cleaned++
    assert.equal(cleaned, queue.length)
    assert.equal((await admin.query('SELECT count(*)::int n FROM file_service.object_deletions')).rows[0].n, queue.length)
    for (const key of touched) {
      if (live)
        await assert.rejects(providers.stores.private.headObject(key), e => e.statusCode === 404)
      else
        assert.equal(mem.objects.has(key), false)
    }
    await admin.query('UPDATE file_service.object_deletions SET due_at=now(), retain_until=now()')
    while (await drainDeletion(gc, gcProviders.stores)) { /* Retry after the last signed PUT expiry. */ }
    const journal = (await admin.query('SELECT collection,before_doc,after_doc FROM file_service.changes ORDER BY seq')).rows
    const replay = { user_storage_files: new Map(), user_storage_quotas: new Map() }
    for (const change of journal) {
      const table = replay[change.collection]
      const id = (change.after_doc || change.before_doc)._id
      assert.deepEqual(table.get(id) ?? null, change.before_doc)
      table.set(id, change.after_doc)
    }
    for (const [collection, table] of [['user_storage_files', 'files'], ['user_storage_quotas', 'quotas']]) {
      const rows = (await admin.query(`SELECT source_doc FROM file_service.${table} WHERE owner_uid IN ($1,$2)`, [uid, other])).rows
      assert.equal(rows.length, replay[collection].size)
      for (const row of rows)
        assert.deepEqual(replay[collection].get(row.source_doc._id), row.source_doc)
    }
    await admin.query('UPDATE file_service.control SET mode=\'shadow\'')
    await assert.rejects(seed(admin, input, 'plan'), /writer history/)
    process.stdout.write(`${JSON.stringify({ source: input.counts, liveCOS: live, activeVisible: (await request('listStorageFiles')).items.length, journalChanges: journal.length, deletedObjects: touched.size, queuedDeletes: cleaned })}\n`)
  }
  finally {
    // Exact keys were generated by this trial; a failed run may have stopped before the worker.
    try {
      for (const key of touched)
        await gcProviders.stores.private.deleteObject(key)
    }
    finally {
      server.closeAllConnections()
      authority.closeAllConnections()
      await Promise.all([api.end(), gc.end(), admin.end(), new Promise(r => server.close(r)), new Promise(r => authority.close(r))])
    }
  }
}

main().catch((error) => {
  const label = error.message?.match(/^[a-z]\w* HTTP \d+ expected \d+$/)?.[0]
  const at = error.stack?.split('\n').find(line => line.includes('trial.mjs:'))?.match(/trial\.mjs:\d+/)?.[0]
  process.stderr.write(`File service trial failed (${label || error.code || error.name} at ${at || 'dependency'}).\n`)
  process.exitCode = 1
})
