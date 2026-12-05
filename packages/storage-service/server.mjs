import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { createIdentity } from './auth.mjs'
import { membershipReader } from './membership.mjs'
import { drainDeletion } from './postgres.mjs'
import { createProviders } from './providers.mjs'
import { createFileServer } from './service.mjs'

export async function runGcOnce(pool, stores, signal, { maxBatches = 200, drain = drainDeletion, stderr = process.stderr } = {}) {
  for (let i = 0; i < maxBatches && !signal?.aborted; i++) {
    if (!await drain(pool, stores))
      return { drained: true, aborted: false, batches: i }
  }
  if (signal?.aborted) {
    stderr.write('File cleanup aborted before completion.\n')
    return { drained: false, aborted: true }
  }
  stderr.write('File cleanup reached batch limit; pending deletions may remain.\n')
  return { drained: false, aborted: false, batches: maxBatches }
}

async function main() {
  const env = process.env
  const mode = process.argv[2]
  const gcLoop = mode === '--gc'
  const gcOnce = mode === '--gc-once'
  const gc = gcLoop || gcOnce
  if (process.argv.length !== (mode ? 3 : 2) || (mode && !gc))
    throw new Error('Unknown storage service mode')
  if (!env.PGHOST || !env.PGDATABASE || !env.PGUSER)
    throw new Error('Configure the file service database and role')
  const loopback = ['127.0.0.1', 'localhost', '::1'].includes(env.PGHOST)
  const ssl = loopback && !env.PGSSLROOTCERT ? false : { ca: env.PGSSLROOTCERT ? readFileSync(env.PGSSLROOTCERT, 'utf8') : undefined, rejectUnauthorized: true }
  const shutdown = new AbortController()
  let server
  function stop() {
    shutdown.abort()
    server?.close()
  }
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  const pool = new pg.Pool({ host: env.PGHOST, ssl, max: gc ? 2 : 12, connectionTimeoutMillis: 3500, application_name: gc ? 'storage-gc' : 'storage-api' })
  try {
    const role = gc ? 'file_service_gc' : 'file_service_api'
    const { rows: [identity] } = await pool.query(`SELECT NOT rolsuper AND NOT rolbypassrls AND pg_has_role(current_user,$1,'member')
      AND NOT pg_has_role(current_user,(SELECT relowner FROM pg_class WHERE oid='file_service.files'::regclass),'member') AS limited
      FROM pg_roles WHERE rolname = current_user`, [role])
    if (!identity?.limited)
      throw new Error('Expected a dedicated non-owner storage role')
    const uploadTtl = 600
    const { stores, check } = createProviders({ privateBucket: env.PRIVATE_COS_BUCKET, assetBucket: env.ASSET_PRIVATE_COS_BUCKET, region: env.PRIVATE_COS_REGION, sessionFile: env.COS_SESSION_FILE, uploadTtl })
    await check()
    if (shutdown.signal.aborted) {
      if (gcOnce)
        process.stderr.write('File cleanup aborted before completion.\n')
      process.exitCode = 1
      return
    }
    if (gcOnce) {
      try {
        const result = await runGcOnce(pool, stores, shutdown.signal)
        if (result.aborted)
          process.exitCode = 1
      }
      catch (error) {
        if (shutdown.signal.aborted) {
          process.stderr.write('File cleanup aborted before completion.\n')
          process.exitCode = 1
          return
        }
        throw error
      }
    }
    else if (gcLoop) {
      while (!shutdown.signal.aborted) {
        try {
          if (!await drainDeletion(pool, stores))
            await delay(1000)
        }
        catch {
          process.stderr.write('File cleanup will retry.\n')
          await delay(3000)
        }
      }
    }
    else {
      const driveToken = env.DRIVE_STORAGE_INTERNAL_TOKEN
      const resumeToken = env.WEB_RESUME_STORAGE_INTERNAL_TOKEN
      const identity = createIdentity({ issuer: env.AUTH_ISSUER, audience: env.STORAGE_AUDIENCE, clients: (env.STORAGE_CLIENT_IDS || '').split(',').map(c => c.trim()), statusUrl: env.AUTH_STATUS_URL, statusSecret: env.AUTH_STATUS_SECRET, driveToken, resumeToken, legacyDelegateStatusUrl: env.STORAGE_DELEGATE_STATUS_SHANGHAI_URL, legacyDelegateStatusSecret: env.STORAGE_DELEGATE_STATUS_SHANGHAI_TOKEN })
      const membershipReaders = {
        shanghai: membershipReader('shanghai', env.STORAGE_MEMBERSHIP_SHANGHAI_URL, env.STORAGE_MEMBERSHIP_SHANGHAI_TOKEN),
        native: membershipReader('native', env.STORAGE_MEMBERSHIP_NATIVE_URL, env.STORAGE_MEMBERSHIP_NATIVE_TOKEN),
      }
      server = createFileServer({ pool, identity, membershipReaders, providers: stores, uploadTtl, driveToken, resumeToken, directoryToken: env.WEB_RESUME_DIRECTORY_TOKEN, resumeWriterToken: env.WEB_RESUME_STORAGE_WRITER_TOKEN, driveWriterToken: env.DRIVE_STORAGE_WRITER_TOKEN, webOrigins: (env.STORAGE_WEB_ORIGINS || '').split(',').map(o => o.trim()).filter(Boolean) })
      await new Promise((resolve, reject) => {
        server.once('error', reject)
        server.once('close', resolve)
        server.listen(Number(env.PORT || 8080), env.HOST || '0.0.0.0')
      })
    }
  }
  finally {
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
    await pool.end()
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch(() => {
    process.stderr.write('File service startup or shutdown failed.\n')
    process.exitCode = 1
  })
}
