import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import process from 'node:process'
import { replayDigest } from '../../packages/storage-service/replay-export.mjs'
import { plain, typed } from './bson.mjs'
import { cloudStore } from './cloudbase.mjs'
import { capture, control, gateId, names, replay, tenant } from './source.mjs'

const require = createRequire(import.meta.url)
const { MongoClient, BSON } = require('mongodb')

const ejson = BSON.EJSON
const encode = v => v === null ? null : ejson.serialize(v, { relaxed: false })
const decode = v => ejson.deserialize(v, { relaxed: false })
const port = Number(process.env.FILE_REPLAY_TRIAL_PORT)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535)
const client = new MongoClient(`mongodb://127.0.0.1:${port}/?directConnection=true&replicaSet=fileReplay`, { promoteValues: false, serverSelectionTimeoutMS: 7000 })
const db = client.db(`file_replay_trial_${randomUUID().replaceAll('-', '')}`)
const [files, quotas] = names
const generation = randomUUID()
const uid = 'Legacy.MixedUID'
const key = 'old-quota-key'
const rawFile = { _id: 'legacyFile', userId: uid, sizeBytes: { $numberInt: '7' }, createdAt: { $numberLong: '108' }, metadata: { weight: { $numberDouble: '3.0' } }, status: 'active' }
const rawQuota = { _id: key, userId: uid, usedBytes: { $numberLong: '7' }, reservedBytes: { $numberInt: '0' }, version: { $numberLong: '1' } }
const rawGate = { _id: gateId, protocol: { $numberInt: '1' }, mode: 'frozen', generation, expiredGeneration: generation }
const snapshot = { files: [plain(rawFile)], quotas: [plain(rawQuota)], memberships: [] }
const baseline = { format: 1, tenant, counts: { files: 1, quotas: 1, memberships: 0 }, snapshot, sha256: createHash('sha256').update(JSON.stringify(snapshot)).digest('hex') }
const afterFile = { ...plain(rawFile), status: 'deleted', extra: 123 }
const added = { _id: 'new-file', userId: uid, status: 'deleted', sizeBytes: 0, createdAt: 2345678901234 }
const afterQuota = { ...plain(rawQuota), usedBytes: 0, version: 2 }
const change = (seq, collection, id, before, after) => ({ seq, collection, key: id, uid, before, after })
const txs = [
  { tx: '50', changes: [change('3', files, rawFile._id, plain(rawFile), afterFile), change('5', quotas, key, plain(rawQuota), afterQuota)] },
  { tx: '55', changes: [change('11', files, rawFile._id, afterFile, null), change('12', files, added._id, null, added)] },
]
const packet = { format: 1, tenant, generation, sourceDigest: baseline.sha256, transactions: txs, pendingDeletions: [], finalDigest: replayDigest({ [files]: [added], [quotas]: [afterQuota] }) }
const envelope = { packet, sha256: replayDigest(packet) }

// Exercise the same raw EJSON request adapter as Shanghai against real MongoDB
// sessions. The server SDK's wire operations below are backed by the native driver.
async function startTransaction() {
  const session = client.startSession()
  const id = randomUUID()
  session.startTransaction({ readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } })
  async function send(action, p) {
    assert.equal(p.transactionId, id)
    const c = db.collection(p.collectionName)
    const filter = p.query ? decode(JSON.parse(p.query)) : {}
    let data
    if (action === 'database.getDocument') {
      const docs = await c.find(filter, { session }).sort({ _id: 1 }).limit(p.limit || 1).toArray()
      data = { list: docs.map(doc => JSON.stringify(encode(doc))) }
    }
    else if (action === 'database.insertDocument') {
      const [doc] = p.data.map(value => decode(JSON.parse(value)))
      data = { insertedIds: [(await c.insertOne(doc, { session })).insertedId] }
    }
    else if (action === 'database.removeDocument') {
      data = { deleted: Number((await c.deleteOne(filter, { session })).deletedCount) }
    }
    else {
      assert.equal(action, 'database.modifyDocument')
      assert.equal(p.upsert, false)
      const fields = decode(JSON.parse(p.data))
      const result = p.merge ? await c.updateOne(filter, fields, { session }) : await c.replaceOne(filter, fields, { session })
      data = { updated: Number(result.modifiedCount) }
    }
    return { data }
  }
  return {
    getTransactionId: () => id,
    getRequestMethod: () => ({ send }),
    async commit() {
      try {
        await session.commitTransaction()
      }
      finally { await session.endSession() }
    },
    async rollback() {
      try {
        if (session.inTransaction())
          await session.abortTransaction()
      }
      finally { await session.endSession() }
    },
  }
}

async function main() {
  const source = cloudStore({ startTransaction })
  await client.connect()
  try {
    for (const [name, doc] of [[control, rawGate], [files, rawFile], [quotas, rawQuota]])
      await db.collection(name).insertOne(decode(doc))
    const archive = await capture(source, baseline, generation)
    const plan = await replay(source, archive, envelope)
    assert.equal(plan.pending, 2)
    await assert.rejects(replay(source, archive, envelope, 'unrelated'), /Rehearse/)
    let writes = 0
    const failure = {
      ...source,
      write(cb) {
        writes++
        if (writes === 2) {
          return source.write(tx => cb({
            ...tx,
            mark() {
              throw new Error('simulated transaction failure')
            },
          }))
        }
        return source.write(cb)
      },
    }
    await assert.rejects(replay(failure, archive, envelope, plan.digest), /simulated transaction failure/)
    assert.deepEqual(await source.read(tx => tx.get(files, rawFile._id)), rawFile)
    assert.equal((await replay(source, archive, envelope)).pending, 2)
    const lost = {
      ...source,
      async write(cb) {
        await source.write(cb)
        throw new Error('lost commit acknowledgement')
      },
    }
    await assert.rejects(replay(lost, archive, envelope, plan.digest), /lost commit acknowledgement/)
    const first = await source.read(tx => tx.get(files, rawFile._id))
    assert.deepEqual(first.createdAt, rawFile.createdAt)
    assert.deepEqual(first.metadata, rawFile.metadata)
    assert.deepEqual(first.sizeBytes, rawFile.sizeBytes)
    assert.equal((await replay(source, archive, envelope)).pending, 1)
    await db.collection(quotas).updateOne({ _id: key }, { $set: { usedBytes: decode({ $numberInt: '0' }) } })
    await assert.rejects(replay(source, archive, envelope, plan.digest), /Source drift/)
    await db.collection(quotas).updateOne({ _id: key }, { $set: { usedBytes: decode({ $numberLong: '0' }) } })
    await db.collection(control).updateOne({ _id: gateId }, { $set: { mode: 'open' } })
    await assert.rejects(replay(source, archive, envelope, plan.digest), /frozen and drained/)
    await db.collection(control).updateOne({ _id: gateId }, { $set: { mode: 'frozen' } })
    assert.equal((await replay(source, archive, envelope, plan.digest)).pending, 0)
    assert.equal((await replay(source, archive, envelope, plan.digest)).pending, 0)
    assert.deepEqual(await source.read(tx => tx.get(quotas, key)), typed(afterQuota, rawQuota))
    assert.equal(await source.read(tx => tx.get(files, rawFile._id)), null)
    const inserted = await source.read(tx => tx.get(files, added._id))
    assert.deepEqual(inserted.createdAt, { $numberLong: '2345678901234' })
    assert.deepEqual(inserted.sizeBytes, { $numberInt: '0' })
    process.stdout.write('MongoDB transactions, exact BSON, frozen gate, ambiguous commit and rerun verified.\n')
  }
  finally {
    await db.dropDatabase()
    await client.close()
  }
}

main().catch((e) => {
  const frame = e.stack?.split('\n').find(v => /(?:source|mongo-trial|bson)\.mjs:\d+/.test(v))?.match(/(?:source|mongo-trial|bson)\.mjs:\d+/)?.[0]
  process.stderr.write(`File BSON trial failed (${e.code || e.name} at ${frame || 'dependency'}).\n`)
  process.exitCode = 1
})
