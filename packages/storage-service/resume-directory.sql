-- Install as the file-service schema owner. Directory writes are separately fenced.
begin;
create table file_service.resume_control (
  singleton boolean primary key default true check(singleton),
  mode text not null check(mode in ('shadow','writer')),
  source_digest text not null check(source_digest ~ '^[0-9a-f]{64}$'),
  generation uuid not null,
  frozen_source boolean not null,
  private_bucket text check(private_bucket ~ '^[a-z0-9][a-z0-9-]+-[0-9]+$'),
  private_region text check(private_region ~ '^[a-z]+-[a-z0-9-]+$'),
  check (mode <> 'writer' or (frozen_source and private_bucket is not null and private_region is not null))
);
create trigger resume_fence before insert or update or delete or truncate on file_service.resume_control
for each statement execute function file_service.fence_mode_change();
create function file_service.guard_resume_control() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
  if (old.mode='writer' or new.mode='writer')
    and row(old.source_digest,old.generation,old.frozen_source,old.private_bucket,old.private_region)
      is distinct from row(new.source_digest,new.generation,new.frozen_source,new.private_bucket,new.private_region) then
    raise exception 'Configure the frozen archive and bucket before enabling the resume writer';
  end if;
  return new;
end;
$$;
create trigger resume_control_source before update on file_service.resume_control
for each row execute function file_service.guard_resume_control();
grant select on file_service.resume_control to file_service_api;

create table file_service.resume_documents (
  source_doc jsonb not null,
  id text collate "C" generated always as (source_doc->>'_id') stored primary key,
  owner_uid text collate "C" generated always as (source_doc->>'userId') stored not null,
  revision uuid not null default uuidv7(),
  check ((source_doc ?& array['_id','userId','slotKey','recordType','schemaVersion','state','version','updatedAt','createdAt','name','templateId','validationStatus']
    and jsonb_typeof(source_doc->'userId')='string' and length(owner_uid) between 1 and 64
    and jsonb_typeof(source_doc->'slotKey')='string' and jsonb_typeof(source_doc->'_id')='string'
    and id ~ '^doc_[a-zA-Z0-9_-]{16,60}$' and source_doc->>'slotKey'=id
    and source_doc->>'recordType'='web_resume_document' and source_doc->'schemaVersion'='1'::jsonb
    and source_doc->>'state' in ('active','trashed','purging') and jsonb_typeof(source_doc->'version')='number' and source_doc->>'version' ~ '^[0-9]{1,16}$'
    and (source_doc->>'version')::numeric between 0 and 9007199254740991
    and jsonb_typeof(source_doc->'updatedAt')='number' and source_doc->>'updatedAt' ~ '^[0-9]{1,15}$'
    and jsonb_typeof(source_doc->'createdAt')='number' and source_doc->>'createdAt' ~ '^[0-9]{1,15}$'
    and jsonb_typeof(source_doc->'name')='string' and jsonb_typeof(source_doc->'templateId')='string'
    and source_doc->>'validationStatus' in ('draft-invalid','valid')
    and (source_doc->>'currentReservationId' is null or source_doc->>'currentReservationId' ~ '^resume_[a-zA-Z0-9_-]{16,60}$')
    and (source_doc->>'pendingSave' is null or (jsonb_typeof(source_doc->'pendingSave')='object'
      and source_doc#>>'{pendingSave,reservationId}' ~ '^resume_[a-zA-Z0-9_-]{16,60}$'))
    and (source_doc->>'state'<>'trashed' or (source_doc->>'purgeAfter' ~ '^[0-9]{1,15}$' and jsonb_typeof(source_doc->'purgeAfter')='number'))
    and (source_doc->>'state'<>'purging' or (source_doc->>'purgeLeaseExpiresAt' ~ '^[0-9]{1,15}$' and jsonb_typeof(source_doc->'purgeLeaseExpiresAt')='number'))
  ) is true)
);
create index resume_owner_state on file_service.resume_documents
  (owner_uid,(source_doc->>'state'),((source_doc->>'updatedAt')::bigint) desc,id);
create unique index resume_current_reservation on file_service.resume_documents
  (owner_uid,(source_doc->>'currentReservationId')) where source_doc->>'currentReservationId' is not null;
create unique index resume_pending_reservation on file_service.resume_documents
  (owner_uid,(source_doc#>>'{pendingSave,reservationId}')) where source_doc#>>'{pendingSave,reservationId}' is not null;
create index resume_due on file_service.resume_documents (((source_doc->>'purgeAfter')::bigint),id)
  where source_doc->>'state'='trashed';
create index resume_stale on file_service.resume_documents (((source_doc->>'purgeLeaseExpiresAt')::bigint),id)
  where source_doc->>'state'='purging';
alter table file_service.resume_documents enable row level security;
create policy resume_owner on file_service.resume_documents to file_service_api
  using(owner_uid=(select current_setting('yunlefun.file_uid',true)));
grant select, insert(source_doc), update(source_doc), delete on file_service.resume_documents to file_service_api;
-- The owner imports verified source rows while shadowed. Runtime roles must
-- take the same lock as mode transitions even for direct SQL outside HTTP.
create function file_service.fence_resume_documents() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
  perform pg_advisory_xact_lock_shared(842709,1);
  if not pg_has_role(current_user,(select relowner from pg_class where oid=tg_relid),'usage')
    and (not exists(select from file_service.control where mode='writer')
      or not exists(select from file_service.resume_control where mode='writer')) then
    raise exception 'Resume directory writes are fenced';
  end if;
  return null;
end;
$$;
create trigger resume_document_write_fence before insert or update or delete or truncate on file_service.resume_documents
for each statement execute function file_service.fence_resume_documents();
create function file_service.resume_revision() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
  if new.source_doc->>'_id' is distinct from old.id or new.source_doc->>'userId' is distinct from old.owner_uid then
    raise exception 'Resume identity is immutable';
  end if;
  new.revision := uuidv7();
  return new;
end;
$$;
create trigger resume_revision before update on file_service.resume_documents for each row execute function file_service.resume_revision();
create table file_service.resume_changes (
  seq bigint generated always as identity primary key, tx xid8 not null default pg_current_xact_id(),
  before_doc jsonb, after_doc jsonb
);
create function file_service.record_resume_change() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
  if exists(select from file_service.resume_control where mode='writer') then
    insert into file_service.resume_changes(before_doc,after_doc) values(old.source_doc,new.source_doc);
  end if;
  return null;
end;
$$;
revoke all on function file_service.record_resume_change() from public;
create trigger resume_change after insert or update or delete on file_service.resume_documents
for each row execute function file_service.record_resume_change();
-- These return trigger and are used only by triggers installed by the owner.
revoke all on function file_service.fence_mode_change(), file_service.guard_resume_control(),
  file_service.fence_resume_documents(), file_service.resume_revision() from public;
commit;
