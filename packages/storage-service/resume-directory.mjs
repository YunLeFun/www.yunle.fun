import { HttpError } from './auth.mjs'

const idPattern = /^doc_[\w-]{16,60}$/
const reservation = /^resume_[\w-]{16,60}$/
const revision = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/
function invalid() {
  throw new HttpError(400, 'Invalid resume directory operation')
}
function conflict() {
  throw new HttpError(409, 'Resume directory changed')
}
function checkId(id) {
  if (typeof id !== 'string' || !idPattern.test(id))
    invalid()
  return id
}
export async function resumeDirectory(client, uid, input) {
  const { rows: [control] } = await client.query('SELECT mode FROM file_service.resume_control WHERE singleton')
  if (!control)
    throw new HttpError(503, 'Resume directory snapshot unavailable')
  const columns = 'source_doc AS doc, revision::text AS rev'
  const table = 'file_service.resume_documents'
  if (input.op === 'get') {
    const { rows } = await client.query(`SELECT ${columns} FROM ${table} WHERE owner_uid=$1 AND id=$2`, [uid, checkId(input.id)])
    return { rows }
  }
  if (input.op === 'list') {
    if (!['active', 'trashed'].includes(input.state))
      invalid()
    const { rows } = await client.query(`SELECT ${columns} FROM ${table} WHERE owner_uid=$1 AND source_doc->>'state'=$2 ORDER BY (source_doc->>'updatedAt')::bigint DESC,id LIMIT 100`, [uid, input.state])
    return { rows }
  }
  if (input.op === 'reservation') {
    if (typeof input.id !== 'string' || !reservation.test(input.id) || !['pending', 'current'].includes(input.field))
      invalid()
    const field = input.field === 'pending' ? 'source_doc#>>\'{pendingSave,reservationId}\'' : 'source_doc->>\'currentReservationId\''
    const { rows } = await client.query(`SELECT ${columns} FROM ${table} WHERE owner_uid=$1 AND ${field}=$2 LIMIT 1`, [uid, input.id])
    return { rows }
  }
  if (input.op !== 'commit' || !Array.isArray(input.reads) || input.reads.length > 2)
    invalid()
  if (control.mode !== 'writer')
    throw new HttpError(503, 'Resume directory writes are fenced')
  const observed = new Map()
  for (const read of input.reads) {
    if (!read || typeof read !== 'object')
      invalid()
    const id = checkId(read.id)
    if (observed.has(id) || (read.rev !== null && (typeof read.rev !== 'string' || !revision.test(read.rev))))
      invalid()
    const { rows } = await client.query(`SELECT revision::text AS rev FROM ${table} WHERE owner_uid=$1 AND id=$2 FOR UPDATE`, [uid, id])
    if ((rows[0]?.rev ?? null) !== read.rev)
      conflict()
    observed.set(id, read.rev)
  }
  if (!input.write)
    return { committed: true }
  const { id, type, data } = input.write
  checkId(id)
  if (type === 'remove') {
    if (!observed.get(id))
      invalid()
    const result = await client.query(`DELETE FROM ${table} WHERE owner_uid=$1 AND id=$2 AND source_doc->>'state'='active' AND source_doc->>'currentReservationId' IS NULL AND source_doc->'version'='0'::jsonb`, [uid, id])
    if (!result.rowCount)
      conflict()
  }
  else {
    if (!data || Array.isArray(data) || typeof data !== 'object' || Object.hasOwn(data, '_id') || data.userId !== uid || data.slotKey !== id || !['active', 'trashed'].includes(data.state))
      invalid()
    if (type === 'set') {
      const result = await client.query(`INSERT INTO ${table}(source_doc) VALUES ($1) ON CONFLICT DO NOTHING`, [{ ...data, _id: id }])
      if (!result.rowCount)
        conflict()
    }
    else if (type === 'update' && observed.get(id)) {
      const result = await client.query(`UPDATE ${table} SET source_doc=source_doc || $3::jsonb WHERE owner_uid=$1 AND id=$2 AND source_doc->>'state'<>'purging'`, [uid, id, data])
      if (!result.rowCount)
        conflict()
    }
    else { invalid() }
  }
  return { committed: true }
}
