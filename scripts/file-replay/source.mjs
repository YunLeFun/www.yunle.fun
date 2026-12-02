import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { isDeepStrictEqual as equal } from 'node:util'
import { replayDigest, validateReplay } from '../../packages/storage-service/replay-export.mjs'
import { validateSnapshot } from '../../packages/storage-service/seed.mjs'
import { plain, typed } from './bson.mjs'

export const names = ['user_storage_files', 'user_storage_quotas']
export const control = 'storage_migration_control'
export const gateId = 'legacy-file-service'
export const tenant = 'yunlefun-8g7ybcxc7345c490'
function sorted(rows) {
  return [...rows].sort((a, b) => Buffer.compare(Buffer.from(a._id), Buffer.from(b._id)))
}

async function gate(tx, generation) {
  const raw = await tx.get(control, gateId)
  assert.ok(raw && raw._id === gateId && plain(raw.protocol) === 1 && raw.mode === 'frozen' && raw.generation === generation && raw.expiredGeneration === generation, 'Source is not frozen and drained in this generation')
  return raw
}

async function snapshot(tx) {
  const result = {}
  for (const name of names) {
    const docs = await tx.scan(name)
    assert.ok(docs.every(doc => typeof doc._id === 'string' && doc._id), 'Expected original string document keys')
    assert.equal(new Set(docs.map(d => d._id)).size, docs.length, 'Duplicate source keys')
    result[name] = sorted(docs)
  }
  return result
}

export async function capture(source, baseline, generation) {
  validateSnapshot(baseline)
  return source.read(async (tx) => {
    const state = await gate(tx, generation)
    assert.ok(state.fileReplay?.generation !== generation, 'A replay already started for this freeze')
    const collections = await snapshot(tx)
    for (const [i, name] of names.entries())
      assert.ok(equal(collections[name].map(plain), sorted(baseline.snapshot[i ? 'quotas' : 'files'])), 'Typed source differs from cutover snapshot')
    const packet = { format: 1, tenant, generation, sourceDigest: baseline.sha256, collections }
    return { packet, sha256: replayDigest(packet) }
  })
}

function checkpoint(raw, packet, expected, total) {
  const value = raw.fileReplay
  if (!value)
    return 0
  if (value.generation !== packet.generation) {
    assert.ok(value.status === 'verified' && value.total === value.completed, 'Prior freeze has an unfinished replay')
    return 0
  }
  assert.ok(value.digest === expected && value.total === String(total) && ['applying', 'verified'].includes(value.status) && typeof value.completed === 'string' && /^(?:0|[1-9]\d*)$/.test(value.completed), 'Another replay is recorded for this freeze')
  const index = Number(value.completed)
  assert.ok(Number.isSafeInteger(index) && index >= 0 && index <= total, 'Invalid source replay checkpoint')
  assert.ok(value.status !== 'verified' || index === total, 'Invalid verified replay receipt')
  return index
}

export async function replay(source, archive, envelope, apply) {
  const packet = validateReplay(envelope)
  const baseline = archive.packet
  assert.ok(archive.sha256 === replayDigest(baseline) && baseline.tenant === tenant && baseline.format === 1 && baseline.generation === packet.generation && baseline.sourceDigest === packet.sourceDigest, 'Typed archive and replay must share the cutover baseline and freeze')
  const digest = replayDigest([archive.sha256, envelope.sha256])
  if (apply !== undefined)
    assert.equal(apply, digest, 'Rehearse these exact inputs before applying')
  const expected = Object.fromEntries(names.map(name => [name, new Map(baseline.collections[name].map(doc => [doc._id, doc]))]))
  const collections = () => Object.fromEntries(names.map(name => [name, sorted(expected[name].values())]))
  const total = packet.transactions.length
  const cursor = await source.read(async (tx) => {
    const frozen = await gate(tx, packet.generation)
    return { completed: checkpoint(frozen, packet, digest, total), started: frozen.fileReplay?.generation === packet.generation, actual: await snapshot(tx) }
  })

  // Reconstruct the BSON images before mutation. On retry the full source must
  // exactly match the last acknowledged PG transaction, including untouched rows.
  const groups = []
  for (let i = 0; i <= total; i++) {
    if (i === cursor.completed)
      assert.ok(equal(collections(), cursor.actual), 'Source drift or partial replay')
    if (i === total)
      break
    const changes = []
    for (const { key, collection, before, after } of packet.transactions[i].changes) {
      const table = expected[collection]
      const old = table.get(key) ?? null
      assert.ok(equal(plain(old), before), 'Legacy before-image mismatch')
      const next = after === null ? null : typed(after, old ?? undefined)
      changes.push({ collection, key, old, next })
      if (next === null)
        table.delete(key)
      else
        table.set(key, next)
    }
    groups.push(changes)
  }
  const end = collections()
  assert.equal(replayDigest(Object.fromEntries(names.map(name => [name, end[name].map(plain)]))), packet.finalDigest, 'Projected legacy final digest mismatch')
  if (apply !== undefined) {
    const receipt = (completed, status) => ({ digest, generation: packet.generation, total: String(total), completed: String(completed), status })
    if (!cursor.started) {
      await source.write(async (tx) => {
        const frozen = await gate(tx, packet.generation)
        checkpoint(frozen, packet, digest, total)
        if (frozen.fileReplay?.generation !== packet.generation)
          await tx.mark(receipt(0, 'applying'))
      })
    }
    for (let i = cursor.completed; i < total; i++) {
      await source.write(async (tx) => {
        const frozen = await gate(tx, packet.generation)
        const done = checkpoint(frozen, packet, digest, total)
        if (done > i)
          return
        assert.equal(done, i, 'Missing previous transaction receipt')
        for (const { collection, key, old, next } of groups[i]) {
          assert.ok(equal(await tx.get(collection, key), old), 'Concurrent source change')
          if (!equal(old, next)) {
            await tx.change(collection, key, old, next)
            assert.ok(equal(await tx.get(collection, key), next), 'Source did not retain requested BSON')
          }
        }
        const nextReceipt = receipt(i + 1, 'applying')
        await tx.mark(nextReceipt)
        assert.ok(equal((await gate(tx, packet.generation)).fileReplay, nextReceipt), 'Missing atomic receipt')
      })
    }
    await source.write(async (tx) => {
      const frozen = await gate(tx, packet.generation)
      assert.equal(checkpoint(frozen, packet, digest, total), total)
      assert.ok(equal(await snapshot(tx), end), 'Final typed readback differs')
      if (frozen.fileReplay?.status !== 'verified')
        await tx.mark(receipt(total, 'verified'))
      assert.ok(equal((await gate(tx, packet.generation)).fileReplay, receipt(total, 'verified')), 'Final receipt differs')
    })
  }
  return { digest, transactions: total, pending: apply === undefined ? total - cursor.completed : 0, finalDigest: packet.finalDigest }
}
