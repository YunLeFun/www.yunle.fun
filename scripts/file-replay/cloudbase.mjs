import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { plain } from './bson.mjs'
import { capture, control, gateId, names, replay, tenant } from './source.mjs'

const requireSdk = createRequire(new URL('../../cloudfunctions/user-storage-api/package.json', import.meta.url))
const stringify = JSON.stringify

export function cloudStore(db, collections = names, marker = 'fileReplay') {
  assert.ok((collections === names && marker === 'fileReplay') || (collections.length === 1 && collections[0] === 'web_resume_documents' && marker === 'resumeReplay'))
  async function transact(write, fn) {
    const transaction = await db.startTransaction()
    let finished = false
    try {
      const transport = transaction.getRequestMethod()
      const transactionId = transaction.getTransactionId()
      assert.ok(typeof transactionId === 'string' && transactionId, 'Missing source transaction')
      async function send(action, collectionName, params) {
        assert.ok([control, ...collections].includes(collectionName), 'Unexpected source collection')
        const answer = await transport.send(`database.${action}`, { collectionName, transactionId, ...params })
        if (answer.code)
          throw Object.assign(new Error('CloudBase transaction operation failed'), { code: answer.code })
        return answer.data
      }
      const tx = {
        async get(name, key) {
          const r = await send('getDocument', name, { queryType: 'DOC', query: stringify({ _id: key }), multi: false })
          assert.ok(Array.isArray(r.list) && r.list.length <= 1)
          return r.list.length ? JSON.parse(r.list[0]) : null
        },
        async scan(name) {
          const docs = []
          for (;;) {
            const query = docs.length ? { _id: { $gt: docs.at(-1)._id } } : {}
            const r = await send('getDocument', name, { queryType: 'WHERE', query: stringify(query), order: '{"_id":1}', limit: 50 })
            const page = r.list.map(v => JSON.parse(v))
            let last = docs.at(-1)?._id
            for (const doc of page) {
              assert.ok(typeof doc._id === 'string' && (!last || Buffer.compare(Buffer.from(last), Buffer.from(doc._id)) < 0), 'Unexpected source key or order')
              last = doc._id
            }
            docs.push(...page)
            if (page.length < 50)
              return docs
          }
        },
        async change(name, key, old, next) {
          assert.ok(write && collections.includes(name))
          const target = { query: stringify({ _id: key }), queryType: 'DOC', multi: false }
          if (old === null) {
            const r = await send('insertDocument', name, { data: [stringify(next)] })
            assert.deepEqual(r.insertedIds, [key])
          }
          else if (next === null) {
            const r = await send('removeDocument', name, target)
            assert.equal(r.deleted, 1)
          }
          else {
            const { _id, ...fields } = next
            assert.equal(_id, key)
            await send('modifyDocument', name, { ...target, data: stringify(fields), merge: false, upsert: false })
          }
        },
        async mark(receipt) {
          assert.ok(write)
          await send('modifyDocument', control, {
            query: stringify({ _id: gateId }),
            queryType: 'DOC',
            multi: false,
            data: stringify({ $set: { [marker]: receipt } }),
            merge: true,
            upsert: false,
          })
        },
      }
      const result = await fn(tx)
      if (write)
        await transaction.commit()
      else
        await transaction.rollback()
      finished = true
      return result
    }
    finally {
      if (!finished)
        await transaction.rollback().catch(() => {})
    }
  }
  return { read: cb => transact(false, cb), write: cb => transact(true, cb) }
}

export function connection(collections = names, marker = 'fileReplay') {
  // The operator CLI shares the function's server SDK. The public file service
  // has no CloudBase SDK dependency or access to this credential file.
  const sdk = requireSdk('@cloudbase/node-sdk')
  const profile = process.env.FILE_REPLAY_CAM_FILE || join(homedir(), '.tccli', 'default.credential')
  const { secretId, secretKey, token } = JSON.parse(readFileSync(profile))
  assert.ok(secretId && secretKey && token, 'Expected a short-lived CAM credential')
  return cloudStore(sdk.init({ env: tenant, region: 'ap-shanghai', secretId, secretKey, sessionToken: token }).database(), collections, marker)
}

async function main() {
  const [action, arg, digest] = process.argv.slice(2)
  const source = connection()
  if (action === '--probe' && process.argv.length === 3) {
    const result = await source.read(async (tx) => {
      const summary = {}
      for (const name of names) {
        const docs = await tx.scan(name)
        for (const doc of docs)
          plain(doc)
        summary[name] = { rows: docs.length, stringKeys: docs.every(v => typeof v._id === 'string'), supportedBson: true }
      }
      return summary
    })
    process.stdout.write(`${JSON.stringify({ tenant, readTransaction: true, collections: result })}\n`)
    return
  }
  assert.ok(!process.stdin.isTTY && arg && (
    (action === '--capture' && process.argv.length === 4 && !process.stdout.isTTY)
    || (action === '--plan' && process.argv.length === 4)
    || (action === '--apply' && process.argv.length === 5 && /^[0-9a-f]{64}$/.test(digest))))
  const chunks = []
  for await (const chunk of process.stdin)
    chunks.push(chunk)
  const input = JSON.parse(Buffer.concat(chunks))
  const output = action === '--capture' ? await capture(source, input, arg) : await replay(source, JSON.parse(readFileSync(arg)), input, digest)
  process.stdout.write(`${JSON.stringify(output)}\n`)
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    const code = /^[A-Z_]+$/.test(e.code) ? e.code : e.name
    process.stderr.write(`File source replay stopped (${code}). Verify the gate, credentials, source types and archived inputs.\n`)
    process.exitCode = 1
  })
}
