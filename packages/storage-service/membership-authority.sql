-- Apply after schema.sql as the file schema owner, with the writer in shadow.
begin;
set local lock_timeout='5s';
select pg_catalog.pg_advisory_xact_lock(842709,1);
lock table file_service.control in access exclusive mode;
do $$ begin
  if exists(select from file_service.control where mode='writer') then
    raise exception 'Close file writes before installing quota authority';
  end if;
end $$;
alter table file_service.control add column membership_source text not null default 'snapshot'
  check(membership_source in ('snapshot','shanghai','native')),
  add constraint writer_uses_live_membership check(mode<>'writer' or membership_source<>'snapshot');
create function file_service.guard_membership_source() returns trigger language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
  if old.mode='writer' and new.membership_source is distinct from old.membership_source then
    raise exception 'Close file writes before changing membership authority' using errcode='55000';
  end if;
  return new;
end $$;
create trigger guard_membership_source before update of membership_source on file_service.control
for each row execute function file_service.guard_membership_source();

-- An old API image cannot silently keep granting its frozen snapshot in writer
-- mode. Shadow reads use only this owner-filtered function under the shared fence.
revoke select on file_service.memberships from file_service_api;
create function file_service.shadow_membership() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
begin
  if not exists(select from file_service.control where singleton and mode='shadow' and membership_source='snapshot') then
    raise exception 'Frozen membership is unavailable' using errcode='55000';
  end if;
  return (select source_doc from file_service.memberships where owner_uid=current_setting('yunlefun.file_uid', true));
end $$;
revoke all on function file_service.shadow_membership(),file_service.guard_membership_source() from public;
grant execute on function file_service.shadow_membership() to file_service_api;
commit;
