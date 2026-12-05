import { assertPrivateStorageKey } from '../../cloudfunctions/user-storage-api/cos-storage.js'
import { UploadRejected } from '../../cloudfunctions/user-storage-api/storage.js'
import { membershipCollection } from './membership.mjs'

const tables = new Map([
  ['user_storage_files', 'file_service.files'],
  ['user_storage_quotas', 'file_service.quotas'],
])

function matchesFilter(doc, filter) {
  return Object.entries(filter || {}).every(([k, v]) => doc?.[k] === v)
}

// The shared storage state machine uses equality selectors, one sort and one page.
// SQL identifiers come only from this module. PostgreSQL also enforces owner RLS.
function storageCollection(client, name, uid, readOnlyState) {
  const table = tables.get(name)
  if (!table)
    throw new Error('Unknown storage collection')
  function where(filter) {
    let limit = 100
    let skip = 0
    let order = ''
    const selector = 'owner_uid = $1 AND source_doc @> $2::jsonb'
    return {
      limit(value) {
        if (!Number.isSafeInteger(value) || value < 1 || value > 100)
          throw new Error('Invalid page limit')
        limit = value
        return this
      },
      skip(value) {
        if (!Number.isSafeInteger(value) || value < 0)
          throw new Error('Invalid page offset')
        skip = value
        return this
      },
      orderBy(field, direction) {
        if (field !== 'createdAt' || direction !== 'desc' || name !== 'user_storage_files')
          throw new Error('Unknown storage sort')
        order = ' ORDER BY (source_doc->>\'createdAt\')::bigint DESC, source_id'
        return this
      },
      async get() {
        if (readOnlyState && name === 'user_storage_quotas' && readOnlyState.hasQuotaOverride) {
          return {
            data: readOnlyState.quotaDoc && matchesFilter(readOnlyState.quotaDoc, filter)
              ? [readOnlyState.quotaDoc]
              : [],
          }
        }
        const { rows } = await client.query(`SELECT source_doc FROM ${table} WHERE ${selector}${order} LIMIT $3 OFFSET $4`, [uid, filter, limit, skip])
        const data = rows.map(row => row.source_doc)
        if (!readOnlyState || name !== 'user_storage_files' || readOnlyState.filePatches.size === 0)
          return { data }
        return {
          data: data
            .map(row => readOnlyState.filePatches.get(row._id || row.reservationId) ?? row)
            .filter(row => matchesFilter(row, filter)),
        }
      },
      async update(patch) {
        if (readOnlyState) {
          const { data } = await this.get()
          if (name === 'user_storage_quotas') {
            if (data.length === 0)
              return { updated: 0 }
            readOnlyState.quotaDoc = { ...data[0], ...patch }
            readOnlyState.hasQuotaOverride = true
            return { updated: 1 }
          }
          for (const row of data) {
            const key = row._id || row.reservationId
            if (key)
              readOnlyState.filePatches.set(key, { ...row, ...patch })
          }
          return { updated: data.length }
        }
        const { rowCount } = await client.query(`UPDATE ${table} SET source_doc = source_doc || $3::jsonb WHERE ${selector}`, [uid, filter, patch])
        return { updated: rowCount }
      },
    }
  }
  return {
    where,
    doc(id) {
      return {
        get: () => where({ _id: id }).limit(1).get(),
        async set(document) {
          if (name !== 'user_storage_quotas' || id !== uid)
            throw new Error('Invalid quota owner')
          if (readOnlyState) {
            readOnlyState.quotaDoc = { ...document, _id: id }
            readOnlyState.hasQuotaOverride = true
            return
          }
          await client.query(`INSERT INTO file_service.quotas (source_doc) VALUES ($1)
            ON CONFLICT (owner_uid) DO UPDATE SET source_doc = excluded.source_doc`, [{ ...document, _id: id }])
        },
      }
    },
    async add(document) {
      if (readOnlyState)
        throw Object.assign(new Error('File writes are fenced'), { code: 'FILE_NOT_WRITER' })
      if (name !== 'user_storage_files')
        throw new Error('Invalid storage insert')
      await client.query('INSERT INTO file_service.files (source_doc) VALUES ($1)', [document])
    },
  }
}

async function loadControl(client) {
  await client.query('SELECT pg_advisory_xact_lock_shared(842709, 1)')
  const { rows: [control] } = await client.query('SELECT mode,membership_source FROM file_service.control WHERE singleton')
  if (!control)
    throw Object.assign(new Error('File snapshot unavailable'), { code: 'FILE_NOT_READY' })
  return control
}

export async function withOwner(pool, uid, operation, { uploadTtl = 600, write = false, readOnly = false, profileForFile, membershipReaders } = {}) {
  if (typeof uid !== 'string' || !uid || uid !== uid.trim())
    throw new Error('Invalid storage subject')
  const client = await pool.connect()
  let broken = false
  let writer = false
  try {
    await client.query(readOnly ? 'BEGIN READ ONLY' : 'BEGIN')
    await client.query('SET LOCAL lock_timeout = \'5s\'')
    const control = await loadControl(client)
    writer = control.mode === 'writer'
    if (write && (readOnly || !writer))
      throw Object.assign(new Error('File writes are fenced'), { code: 'FILE_NOT_WRITER' })
    await client.query('SELECT set_config(\'yunlefun.file_uid\', $1, true), pg_advisory_xact_lock(hashtextextended($1, 761218))', [uid])
    const membership = membershipCollection(client, uid, control.membership_source, membershipReaders)
    const readOnlyState = readOnly ? { quotaDoc: null, hasQuotaOverride: false, filePatches: new Map() } : undefined
    const db = {
      quotaNow: control.membership_source !== 'snapshot' ? Date.now : undefined,
      async newReservationId() {
        const { rows: [row] } = await client.query('SELECT uuidv7()::text AS id')
        return row.id
      },
      collection: name => name === 'user_memberships' ? membership : storageCollection(client, name, uid, readOnlyState),
      async enqueue(profile, key) {
        if (readOnly)
          throw Object.assign(new Error('File writes are fenced'), { code: 'FILE_NOT_WRITER' })
        assertPrivateStorageKey(key)
        await client.query(`INSERT INTO file_service.object_deletions (profile, object_key, owner_uid, retain_until)
          VALUES ($1, $2, $3, clock_timestamp() + make_interval(secs => $4))
          ON CONFLICT (profile, object_key) DO UPDATE SET retain_until = greatest(file_service.object_deletions.retain_until, excluded.retain_until)`, [profile, key, uid, uploadTtl])
        return {}
      },
      async onReservationExpired(file) {
        if (readOnly)
          return
        const profile = profileForFile(file)
        if (file.storageKey) {
          await db.enqueue(profile, file.storageKey)
          if (file.kind === 'asset')
            await db.enqueue(profile, `${file.storageKey}.accepted`)
        }
      },
    }
    const result = await operation(db, client)
    await client.query(writer && !readOnly ? 'COMMIT' : 'ROLLBACK')
    return result
  }
  catch (error) {
    // Oversize, wrong type or failed integrity explicitly expired the reservation
    // and released quota. Ordinary validation and dependency failures roll back.
    try {
      await client.query(writer && !readOnly && error instanceof UploadRejected ? 'COMMIT' : 'ROLLBACK')
    }
    catch (dbError) {
      broken = true
      throw dbError
    }
    throw error
  }
  finally { client.release(broken) }
}

export async function drainDeletion(pool, stores) {
  const client = await pool.connect()
  let broken = false
  try {
    await client.query('BEGIN')
    if ((await loadControl(client)).mode !== 'writer') {
      await client.query('ROLLBACK')
      return false
    }
    const { rows: [row] } = await client.query(`SELECT profile, object_key, retain_until FROM file_service.object_deletions
      WHERE due_at <= clock_timestamp() ORDER BY due_at LIMIT 1 FOR UPDATE SKIP LOCKED`)
    if (row) {
      const key = assertPrivateStorageKey(row.object_key)
      try {
        await stores[row.profile].deleteObject(key)
      }
      catch (error) {
        await client.query('UPDATE file_service.object_deletions SET due_at = clock_timestamp() + interval \'30 seconds\' WHERE profile=$1 AND object_key=$2', [row.profile, key])
        await client.query('COMMIT')
        throw error
      }
      const params = [row.profile, key]
      const removed = await client.query('DELETE FROM file_service.object_deletions WHERE profile=$1 AND object_key=$2 AND retain_until <= clock_timestamp()', params)
      if (!removed.rowCount)
        await client.query('UPDATE file_service.object_deletions SET due_at = retain_until WHERE profile=$1 AND object_key=$2', params)
    }
    await client.query('COMMIT')
    return Boolean(row)
  }
  catch (error) {
    try {
      await client.query('ROLLBACK')
    }
    catch {
      broken = true
    }
    throw error
  }
  finally { client.release(broken) }
}
