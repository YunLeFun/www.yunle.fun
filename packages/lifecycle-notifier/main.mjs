import { readFileSync } from 'node:fs'
import process from 'node:process'
import { checkServerIdentity } from 'node:tls'
import pg from 'pg'
import { loadEmailConfig } from '../../cloudfunctions/account-lifecycle-notifier/config.js'
import { getTencentEmailStatus, sendTencentEmail } from '../transactional-email/delivery.js'
import { processQueue } from './worker.mjs'

async function main() {
  const mode = process.argv[2]
  const { PGHOST: host, PGDATABASE: database, PGUSER: user, PGSSLROOTCERT: ca, AUTH_IDENTITY_SOURCE: source } = process.env
  if (process.argv.length !== 3 || !['inventory', 'run'].includes(mode) || !host || !database || !user || !source)
    throw new Error('Invalid notifier configuration')
  if (!ca && !['localhost', '127.0.0.1', '::1'].includes(host))
    throw new Error('Remote PostgreSQL requires a CA')
  const pool = new pg.Pool({ host, database, user, max: 3, application_name: 'account-lifecycle-notifier', connectionTimeoutMillis: 5000, statement_timeout: 10000, ssl: ca ? { ca: readFileSync(ca), rejectUnauthorized: true, checkServerIdentity: (_, cert) => checkServerIdentity(host, cert) } : false })
  try {
    if (mode === 'inventory') {
      const { rows } = await pool.query('SELECT account_ops.mail_inventory($1) AS counts', [source])
      process.stdout.write(`${JSON.stringify(rows[0].counts)}\n`)
      return
    }
    const config = loadEmailConfig()
    if (config.mode !== 'live' || !process.env.SES_SESSION_FILE)
      throw new Error('Configure live delivery and a scoped SES session file')
    const session = JSON.parse(readFileSync(process.env.SES_SESSION_FILE, 'utf8'))
    if (!session.TmpSecretId || !session.TmpSecretKey || !session.Token || !Number.isFinite(session.ExpiredTime) || session.ExpiredTime < Date.now() / 1000 + 300)
      throw new Error('Invalid SES session')
    const { default: sdk } = await import('tencentcloud-sdk-nodejs-ses')
    const client = new sdk.ses.v20201002.Client({
      credential: { secretId: session.TmpSecretId, secretKey: session.TmpSecretKey, token: session.Token },
      region: config.region,
      profile: { httpProfile: { reqTimeout: 8 } },
    })
    const report = await processQueue(pool, source, config, {
      send: message => sendTencentEmail(client, config, message),
      status: receipt => getTencentEmailStatus(client, receipt),
    })
    process.stdout.write(`${JSON.stringify(report)}\n`)
    if (report.errors || report.unknown || report.inventory.unresolved)
      process.exitCode = 1
  }
  finally { await pool.end() }
}

main().catch(() => {
  console.error('Lifecycle notifier failed')
  process.exitCode = 1
})
