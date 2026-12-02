import { Buffer } from 'node:buffer'
import { randomBytes } from 'node:crypto'
import authority from '../../cloudfunctions/user-storage-api/membership-authority.js'

const unavailable = () => Object.assign(new Error('File quota membership authority unavailable'), { code: 'FILE_MEMBERSHIP_UNAVAILABLE' })

// The operator pins the endpoint and a separate credential for each authority.
// The caller's UID already passed the file API's token and lifecycle checks.
export function membershipReader(source, endpoint, token) {
  if (!endpoint && !token)
    return undefined
  const url = new URL(endpoint)
  if (!['shanghai', 'native'].includes(source) || typeof token !== 'string' || token.length < 32
    || url.username || url.password || url.search || url.hash
    || !(url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === '127.0.0.1'))) {
    throw new Error('Invalid file membership authority configuration')
  }
  return async (uid) => {
    const request = { contract: authority.contract, uid, nonce: randomBytes(32).toString('hex') }
    try {
      const res = await fetch(url, { method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(3500), headers: { 'x-yunle-storage-membership': authority.contract, 'content-type': 'application/json', 'authorization': `Bearer ${token}` }, body: JSON.stringify(request) })
      if (!res.ok || res.headers.get('content-type')?.split(';')[0] !== 'application/json')
        throw unavailable()
      const parts = []
      let bytes = 0
      for await (const chunk of res.body) {
        bytes += chunk.length
        if (bytes > 4096)
          throw unavailable()
        parts.push(chunk)
      }
      const decision = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(parts)))
      if (!decision || Object.keys(decision).length !== 6 || decision.authority !== source || decision.tenant !== authority.tenant
        || decision.contract !== request.contract || decision.uid !== uid || decision.nonce !== request.nonce
        || !authority.validMembership(decision.membership)) {
        throw unavailable()
      }
      return decision.membership
    }
    catch { throw unavailable() }
  }
}

export function membershipCollection(client, uid, source, readers) {
  let decision
  return { doc(id) {
    if (id !== uid)
      throw unavailable()
    return { async get() {
      if (source === 'snapshot') {
        const { rows } = await client.query('SELECT file_service.shadow_membership() AS doc')
        return { data: rows[0].doc }
      }
      if (!readers?.[source])
        throw unavailable()
      // Share a single confirmed decision only within this owner's transaction.
      decision ??= readers[source](uid)
      return { data: await decision }
    } }
  } }
}
