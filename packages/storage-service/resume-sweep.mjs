// One explicit run. Scheduling and writer handoff belong to the deployment operator.
import { readFileSync } from 'node:fs'
import process from 'node:process'
import pg from 'pg'
import { sweepResumeBatch } from './resume-purge.mjs'

async function main() {
  const env = process.env
  if (process.argv.length !== 2 || !env.PGHOST || !env.PGDATABASE || !env.PGUSER)
    throw new Error('Configure a dedicated Web Resume worker database login')
  const local = ['127.0.0.1', 'localhost', '::1'].includes(env.PGHOST)
  const ssl = local && !env.PGSSLROOTCERT ? false : { ca: env.PGSSLROOTCERT ? readFileSync(env.PGSSLROOTCERT, 'utf8') : undefined, rejectUnauthorized: true }
  const pool = new pg.Pool({ host: env.PGHOST, ssl, max: 2, connectionTimeoutMillis: 3500, application_name: 'resume-purge' })
  try {
    const { rows: [role] } = await pool.query(`SELECT NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication)
      AND NOT EXISTS(SELECT FROM pg_roles r WHERE r.rolname NOT IN(current_user,'file_service_resume_worker') AND pg_has_role(current_user,r.oid,'member'))
      AND NOT has_schema_privilege(current_user,'file_service','CREATE')
      AND NOT EXISTS(SELECT FROM pg_class r JOIN pg_namespace n ON n.oid=r.relnamespace
        WHERE n.nspname='file_service' AND r.relkind IN ('r','p','v','m','f') AND
          (has_table_privilege(current_user,r.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          OR has_any_column_privilege(current_user,r.oid,'SELECT,INSERT,UPDATE,REFERENCES')))
      AND pg_has_role(current_user,'file_service_resume_worker','member') AND NOT pg_has_role(current_user,'file_service_api','member') AND NOT pg_has_role(current_user,'file_service_gc','member')
      AND NOT pg_has_role(current_user,(SELECT relowner FROM pg_class WHERE oid='file_service.resume_documents'::regclass),'member') AS limited
      FROM pg_roles WHERE rolname=current_user`)
    if (!role?.limited)
      throw new Error('Expected a dedicated non-owner Web Resume worker role')
    const result = await sweepResumeBatch(pool, { generation: env.WEB_RESUME_DIRECTORY_GENERATION })
    process.stdout.write(`${JSON.stringify(result)}\n`)
    if (result.errors)
      process.exitCode = 1
  }
  catch {
    process.stderr.write('Web Resume purge was not completed.\n')
    process.exitCode = 1
  }
  finally {
    await pool.end()
  }
}

main().catch(() => {
  process.stderr.write('Invalid Web Resume worker configuration.\n')
  process.exitCode = 1
})
