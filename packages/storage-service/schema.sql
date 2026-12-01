-- Apply once as the schema owner in the dedicated PostgreSQL 18 file service database.
begin;
create schema file_service;
revoke all on schema file_service from public;
-- These roles are either dedicated managed logins or groups granted to separate logins.
do $$
begin
  if (select count(*) from pg_catalog.pg_roles where rolname in ('file_service_api','file_service_gc')
      and not (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolreplication)) <> 2
    or pg_has_role('file_service_api','file_service_gc','member')
    or pg_has_role('file_service_gc','file_service_api','member')
    or pg_has_role('file_service_api',current_user,'member')
    or pg_has_role('file_service_gc',current_user,'member') then
    raise exception 'The file service requires two separate unprivileged runtime roles';
  end if;
end;
$$;
grant usage on schema file_service to file_service_api, file_service_gc;

create table file_service.quotas (
  source_doc jsonb not null,
  owner_uid text collate "C" generated always as (source_doc->>'userId') stored primary key,
  check (jsonb_typeof(source_doc->'userId') = 'string' and owner_uid <> ''),
  check (source_doc ? '_id' and jsonb_typeof(source_doc->'_id') = 'string' and source_doc->>'_id' = owner_uid),
  check (source_doc ?& array['usedBytes','reservedBytes'] and jsonb_typeof(source_doc->'usedBytes') = 'number'
    and jsonb_typeof(source_doc->'reservedBytes') = 'number' and (source_doc->>'usedBytes')::bigint >= 0 and (source_doc->>'reservedBytes')::bigint >= 0)
);
create table file_service.files (
  id uuid primary key default uuidv7(),
  source_doc jsonb not null,
  owner_uid text collate "C" generated always as (source_doc->>'userId') stored not null references file_service.quotas(owner_uid),
  source_id text collate "C" generated always as (source_doc->>'_id') stored not null unique,
  status text generated always as (source_doc->>'status') stored not null,
  check (owner_uid <> '' and jsonb_typeof(source_doc->'userId') = 'string'),
  check (source_id <> '' and jsonb_typeof(source_doc->'_id') = 'string'),
  check (status in ('active', 'reserved', 'finalizing', 'deleted', 'expired'))
);
create unique index files_reservation on file_service.files (owner_uid, (source_doc->>'reservationId'));
create index files_status on file_service.files (owner_uid, status);
create table file_service.memberships (
  owner_uid text collate "C" primary key,
  source_doc jsonb not null check (jsonb_typeof(source_doc->'_id') = 'string' and source_doc->>'_id' = owner_uid)
);
create table file_service.object_deletions (
  profile text not null check (profile in ('private', 'asset')),
  object_key text collate "C" not null check (starts_with(object_key, 'user-storage/')),
  owner_uid text collate "C" not null,
  due_at timestamptz not null default now(),
  -- A signed staging PUT can arrive again after the first deletion.
  retain_until timestamptz not null,
  primary key (profile, object_key)
);
create index deletions_due on file_service.object_deletions(due_at);
alter table file_service.quotas enable row level security;
alter table file_service.files enable row level security;
alter table file_service.memberships enable row level security;
alter table file_service.object_deletions enable row level security;
create policy quota_owner on file_service.quotas to file_service_api
using (owner_uid = (select current_setting('yunlefun.file_uid', true)));
create policy file_owner on file_service.files to file_service_api
using (owner_uid = (select current_setting('yunlefun.file_uid', true)));
create policy membership_owner on file_service.memberships for select to file_service_api
using (owner_uid = (select current_setting('yunlefun.file_uid', true)));
create policy queue_owner on file_service.object_deletions to file_service_api
using (owner_uid = (select current_setting('yunlefun.file_uid', true)));
create policy gc_queue on file_service.object_deletions to file_service_gc using (true);
grant select, insert (source_doc), update (source_doc) on file_service.files, file_service.quotas to file_service_api;
grant select on file_service.memberships to file_service_api;
grant select, insert, update (retain_until) on file_service.object_deletions to file_service_api;
grant select, delete, update (due_at) on file_service.object_deletions to file_service_gc;
create table file_service.control (
  singleton boolean primary key default true check (singleton),
  source_digest text not null check (source_digest ~ '^[a-f0-9]{64}$'),
  mode text not null default 'shadow' check (mode in ('shadow','writer'))
);
grant select on file_service.control to file_service_api, file_service_gc;
create function file_service.fence_mode_change() returns trigger language plpgsql
set search_path = pg_catalog as $$
begin
  perform pg_advisory_xact_lock(842709, 1);
  return null;
end;
$$;
create trigger storage_mode_change before update or delete or truncate on file_service.control
for each statement execute function file_service.fence_mode_change();

create table file_service.changes (
  seq bigint generated always as identity primary key,
  tx xid8 not null default pg_current_xact_id(),
  collection text not null,
  owner_uid text collate "C" not null,
  before_doc jsonb,
  after_doc jsonb
);
create function file_service.record_change() returns trigger language plpgsql security definer
set search_path = pg_catalog as $$
begin
  if exists (select from file_service.control where mode = 'writer') then
    insert into file_service.changes (collection, owner_uid, before_doc, after_doc)
    values (tg_argv[0], coalesce(new.owner_uid, old.owner_uid), old.source_doc, new.source_doc);
  end if;
  return null;
end;
$$;
revoke all on function file_service.record_change() from public;
create trigger storage_file_change after insert or update or delete on file_service.files
for each row execute function file_service.record_change('user_storage_files');
create trigger storage_quota_change after insert or update or delete on file_service.quotas
for each row execute function file_service.record_change('user_storage_quotas');
commit;
