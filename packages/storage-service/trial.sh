#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
name="ylf-storage-service-$(openssl rand -hex 8)"
image=postgres:18.6-alpine@sha256:9ba53c7d41ea093baf5c1ba635ba5434c4f979880527d49bb7d9237d3193085b
export POSTGRES_PASSWORD
POSTGRES_PASSWORD=$(openssl rand -hex 32)
cleanup() { docker rm -fv "$name" >/dev/null 2>&1 || true; }
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
docker run -d --pull=missing --name "$name" --memory 256m --memory-swap 256m --tmpfs /var/lib/postgresql:rw,size=192m \
  -p 127.0.0.1::5432 -e POSTGRES_PASSWORD -e POSTGRES_DB=storage_trial "$image" >/dev/null
for ((i=0; i<100; i++)); do
  if docker exec "$name" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then break; fi
  sleep 0.25
done
export STORAGE_TRIAL_PORT
STORAGE_TRIAL_PORT=$(docker port "$name" 5432/tcp | cut -d: -f2)
node packages/storage-service/trial.mjs "$@"
docker exec "$name" createdb -U postgres restored_files
docker exec "$name" sh -ec 'set -o pipefail; pg_dump -U postgres -Fc storage_trial | pg_restore -U postgres --exit-on-error -d restored_files'
for db in storage_trial restored_files; do
  digest=$(docker exec "$name" psql -XqAt -U postgres -d "$db" -v ON_ERROR_STOP=1 -c "select md5(coalesce(string_agg(v,E'\n' order by v),'')) from (
    select row_to_json(c)::text v from file_service.control c union all select row_to_json(f)::text from file_service.files f
    union all select row_to_json(q)::text from file_service.quotas q union all select row_to_json(m)::text from file_service.memberships m
    union all select row_to_json(d)::text from file_service.object_deletions d union all select row_to_json(j)::text from file_service.changes j) a")
  authority_acl=$(docker exec "$name" psql -XqAt -U postgres -d "$db" -v ON_ERROR_STOP=1 -c "select
    not has_table_privilege('file_service_api','file_service.memberships','select')
    and has_function_privilege('file_service_api','file_service.shadow_membership()','execute')
    and not has_function_privilege('file_service_gc','file_service.shadow_membership()','execute')
    and exists(select from file_service.control where mode='shadow' and membership_source='shanghai')")
  [[ "$authority_acl" == t ]]
  [[ -n "$digest" ]]
  if [[ "$db" == storage_trial ]]; then expected=$digest; else [[ "$digest" == "$expected" ]]; fi
done
echo 'Restored file rows, UUIDs, quotas, memberships, writer fence, deletion queue and journal match.'

docker exec "$name" createdb -U postgres storage_replay
replay=$(node packages/storage-service/replay-trial.mjs prepare)
docker exec "$name" createdb -U postgres restored_replay
docker exec "$name" sh -ec 'set -o pipefail; pg_dump -U postgres -Fc storage_replay | pg_restore -U postgres --exit-on-error -d restored_replay'
recovered=$(node packages/storage-service/replay-trial.mjs restored)
[[ "$replay" =~ ^[0-9a-f]{64}$ && "$recovered" == "$replay" ]]
echo 'Restored transaction groups, raw legacy keys, quota images, digest and failed export retries match.'

docker exec "$name" createdb -U postgres storage_resume
resume=$(node packages/storage-service/resume-trial.mjs prepare)
docker exec "$name" createdb -U postgres restored_resume
docker exec "$name" sh -ec 'set -o pipefail; pg_dump -U postgres -Fc storage_resume | pg_restore -U postgres --exit-on-error -d restored_resume'
restored_resume=$(node packages/storage-service/resume-trial.mjs restored)
[[ "$resume" =~ ^[0-9a-f]{64}$ && "$restored_resume" == "$resume" ]]
echo 'Restored nonempty resume metadata, CAS writes, file quota, deletion queue, lease and typed return packet match.'
