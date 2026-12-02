-- Run as the file-service schema owner after resume-directory.sql.
begin;
do $$
begin
  if not exists(select from pg_roles where rolname='file_service_resume_worker'
    and not (rolbypassrls or rolsuper or rolcreaterole or rolcreatedb or rolreplication))
    or exists(select from pg_roles r where r.rolname<>'file_service_resume_worker'
      and pg_has_role('file_service_resume_worker',r.oid,'member'))
    or has_schema_privilege('file_service_resume_worker','file_service','CREATE')
    or exists(select from pg_class r join pg_namespace n on n.oid=r.relnamespace
      where n.nspname='file_service' and r.relkind in ('r','p','v','m','f') and
        (has_table_privilege('file_service_resume_worker',r.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
        or has_any_column_privilege('file_service_resume_worker',r.oid,'SELECT,INSERT,UPDATE,REFERENCES')))
    or pg_has_role('file_service_api','file_service_resume_worker','member')
    or pg_has_role('file_service_resume_worker','file_service_api','member')
    or pg_has_role('file_service_gc','file_service_resume_worker','member')
    or pg_has_role('file_service_resume_worker','file_service_gc','member')
    or pg_has_role('file_service_resume_worker',current_user,'member') then
    raise exception 'Expected an isolated file_service_resume_worker group';
  end if;
end;
$$;
grant usage on schema file_service to file_service_resume_worker;
create function file_service.claim_resume_purge(expected_generation uuid)
returns table(attempt uuid)
language plpgsql security definer set search_path=pg_catalog as $$
declare
  stamp bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  chosen text;
begin
  perform pg_advisory_xact_lock_shared(842709,1);
  if not exists(select from file_service.control c where c.mode='writer')
     or not exists(select from file_service.resume_control c where c.mode='writer' and c.generation=expected_generation) then
    raise exception 'Resume worker is fenced';
  end if;
  select d.id into chosen from file_service.resume_documents d
    where (d.source_doc->>'state'='trashed' and (d.source_doc->>'purgeAfter')::bigint <= stamp)
       or (d.source_doc->>'state'='purging' and (d.source_doc->>'purgeLeaseExpiresAt')::bigint <= stamp)
    order by coalesce((d.source_doc->>'purgeLeaseExpiresAt')::bigint,(d.source_doc->>'purgeAfter')::bigint),d.id
    limit 1 for update skip locked;
  if chosen is null then return; end if;
  attempt := gen_random_uuid();
  update file_service.resume_documents d set source_doc=d.source_doc || jsonb_build_object(
    'state','purging','purgeAttemptId',attempt,'purgeLeaseExpiresAt',stamp+900000,
    'purgeStartedAt',coalesce((d.source_doc->>'purgeStartedAt')::bigint,stamp),
    'updatedAt',stamp,'version',(d.source_doc->>'version')::bigint+1)
    where d.id=chosen;
  return next;
end;
$$;
revoke all on function file_service.claim_resume_purge(uuid) from public;
grant execute on function file_service.claim_resume_purge(uuid) to file_service_resume_worker;

-- Workers have no row privileges and supply neither a UID, object locator nor quota delta.
create unique index resume_attempt on file_service.resume_documents ((source_doc->>'purgeAttemptId'))
  where source_doc->>'state'='purging' and source_doc->>'purgeAttemptId' is not null;
create function file_service.finish_resume_purge(expected_generation uuid, lease uuid)
returns text language plpgsql security definer set search_path=pg_catalog as $$
declare
  stamp bigint;
  tenant_bucket text;
  tenant_region text;
  subject text;
  doc jsonb;
  file_doc jsonb;
  quota_doc jsonb;
  rid text;
  object_key text;
  prefix text;
  size_bytes bigint;
begin
  perform pg_advisory_xact_lock_shared(842709,1);
  select c.private_bucket,c.private_region into tenant_bucket,tenant_region from file_service.resume_control c
    where c.mode='writer' and c.generation=expected_generation;
  if tenant_bucket is null or not exists(select from file_service.control c where c.mode='writer') then
    raise exception 'Resume worker is fenced';
  end if;
  select d.owner_uid into subject from file_service.resume_documents d
    where d.source_doc->>'state'='purging' and d.source_doc->>'purgeAttemptId'=lease::text;
  if not found then return 'expired'; end if;
  perform pg_advisory_xact_lock(hashtextextended(subject,761218));
  stamp := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  select d.source_doc into doc from file_service.resume_documents d where d.owner_uid=subject
    and d.source_doc->>'state'='purging' and d.source_doc->>'purgeAttemptId'=lease::text
    and (d.source_doc->>'purgeLeaseExpiresAt')::bigint>stamp for update;
  if not found then return 'expired'; end if;
  rid := doc->>'currentReservationId';
  begin
    if doc->>'pendingSave' is not null or exists(select from file_service.files f where f.owner_uid=subject
      and f.source_doc->>'slotKey'=doc->>'_id' and f.status in ('active','reserved','finalizing')
      and f.source_doc->>'reservationId' is distinct from rid) then
      raise exception sqlstate 'P0101' using message='Unsettled resume slot';
    end if;
    if rid is not null then
      select f.source_doc into file_doc from file_service.files f where f.owner_uid=subject and f.source_doc->>'reservationId'=rid for update;
      object_key := file_doc->>'storageKey';
      prefix := 'user-storage/' || coalesce(nullif(left(trim(both '_' from regexp_replace(subject collate "C",'[^A-Za-z0-9_.-]+','_','g')),96),''),'user') || '/web-resume/' || rid || '/';
      if (file_doc->>'appId'='web-resume' and file_doc->>'kind'='resume' and file_doc->>'slotKey'=doc->>'_id'
        and file_doc->>'status' in ('active','deleted','expired') and coalesce(file_doc->>'stagingKey','')=''
        and subject=btrim(subject) and split_part(prefix,'/',2) not in ('.','..')
        and char_length(object_key)<=1024 and position(chr(92) in object_key)=0 and object_key=btrim(object_key)
        and starts_with(object_key,prefix) and substring(object_key from length(prefix)+1) ~ '^[^/[:cntrl:]]+$'
        and substring(object_key from length(prefix)+1) not in ('.','..')
        and file_doc->>'storageBucket'=tenant_bucket and file_doc->>'storageRegion'=tenant_region
        and file_doc->>'fileId'='cos://' || tenant_bucket || '/' || object_key
        and file_doc->>'objectKey'=object_key and coalesce(file_doc->>'storageProvider','cos')='cos') is not true then
        raise exception sqlstate 'P0101' using message='Unverified resume file locator';
      end if;
      if file_doc->>'status'='active' then
        select q.source_doc into quota_doc from file_service.quotas q where q.owner_uid=subject for update;
        if ((file_doc->>'sizeBytes') ~ '^[0-9]{1,15}$' and (quota_doc->>'version') ~ '^[0-9]{1,15}$'
          and (quota_doc->>'usedBytes')::bigint >= (file_doc->>'sizeBytes')::bigint) is not true then
          raise exception sqlstate 'P0101' using message='Unverified quota charge';
        end if;
        if exists(select from file_service.files f where f.source_id<>file_doc->>'_id'
          and f.status in ('active','reserved','finalizing')
          and object_key in (f.source_doc->>'storageKey',f.source_doc->>'objectKey',f.source_doc->>'stagingKey')) then
          raise exception sqlstate 'P0101' using message='Referenced resume object';
        end if;
        size_bytes := (file_doc->>'sizeBytes')::bigint;
        insert into file_service.object_deletions as q(profile,object_key,owner_uid,retain_until)
          values('private',object_key,subject,clock_timestamp()+interval '1 hour')
          on conflict on constraint object_deletions_pkey do update set retain_until=greatest(q.retain_until,excluded.retain_until)
            where q.owner_uid=excluded.owner_uid;
        if not found then raise exception sqlstate 'P0101' using message='Conflicting object owner'; end if;
        update file_service.files f set source_doc=f.source_doc || jsonb_build_object('status','deleted','deletedAt',stamp,'updatedAt',stamp)
          where f.owner_uid=subject and f.source_doc->>'reservationId'=rid;
        update file_service.quotas q set source_doc=q.source_doc || jsonb_build_object('usedBytes',(quota_doc->>'usedBytes')::bigint-size_bytes,
          'version',(quota_doc->>'version')::bigint+1,'updatedAt',stamp) where q.owner_uid=subject;
      end if;
    end if;
    delete from file_service.resume_documents d where d.id=doc->>'_id' and d.owner_uid=subject;
  exception when sqlstate 'P0101' then
    -- Retry a mismatched catalog after an hour. It must stay un-restorable while purging.
    update file_service.resume_documents d set source_doc=d.source_doc || jsonb_build_object(
      'purgeLeaseExpiresAt',stamp+3600000,'updatedAt',stamp,'version',(doc->>'version')::bigint+1)
      where d.id=doc->>'_id' and d.owner_uid=subject;
    return 'deferred';
  end;
  return 'purged';
end;
$$;
revoke all on function file_service.finish_resume_purge(uuid,uuid) from public;
grant execute on function file_service.finish_resume_purge(uuid,uuid) to file_service_resume_worker;
commit;
