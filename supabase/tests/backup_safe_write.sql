-- Run against an isolated test project after 030; all fixtures are rolled back.
begin;
insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data)
values ('00000000-0000-4000-8000-000000000221', 'backup-test@example.invalid',
        '{"username":"backup_test_user"}'::jsonb, '{"provider":"email","providers":["email"]}'::jsonb);
do $$ begin
  if (select public from storage.buckets where id='library-backup-covers') is distinct from false then
    raise exception 'Backup covers bucket is not private';
  end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000221', true);
do $$
declare first_revision timestamptz; second_revision timestamptz; stored text; visible_covers integer;
begin
  begin
    perform public.save_library_backup('00000000-0000-4000-8000-000000000221', '{}', null);
    raise exception 'Backup succeeded without consent';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects(bucket_id, name)
    values ('library-backup-covers', '00000000-0000-4000-8000-000000000221/before-consent.png');
    raise exception 'Cover upload succeeded without consent';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.library_backups(data) values ('{}');
    raise exception 'Legacy direct write succeeded';
  exception when insufficient_privilege then null;
  end;
  if has_column_privilege('authenticated', 'public.library_backups', 'data', 'insert')
     or has_column_privilege('authenticated', 'public.library_backups', 'data', 'update') then
    raise exception 'Legacy column-level write privilege remains';
  end if;
  begin
    perform public.enable_library_backup(null);
    raise exception 'Null account consent succeeded';
  exception when insufficient_privilege then null;
  end;
  perform public.enable_library_backup('00000000-0000-4000-8000-000000000221');
  insert into storage.objects(bucket_id, name)
  values ('library-backup-covers', '00000000-0000-4000-8000-000000000221/own.png');
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000222', true);
  select count(*) into visible_covers from storage.objects where bucket_id='library-backup-covers';
  if visible_covers <> 0 then raise exception 'Another account can read backup covers'; end if;
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000221', true);
  begin
    insert into storage.objects(bucket_id, name)
    values ('library-backup-covers', '00000000-0000-4000-8000-000000000222/other.png');
    raise exception 'Another account cover upload succeeded';
  exception when insufficient_privilege then null;
  end;
  first_revision := public.save_library_backup('00000000-0000-4000-8000-000000000221', '{"test":"first"}', null);
  second_revision := public.save_library_backup('00000000-0000-4000-8000-000000000221', '{"test":"second"}', first_revision);
  begin
    perform public.save_library_backup(null, '{}', second_revision);
    raise exception 'Null account write succeeded';
  exception when insufficient_privilege then null;
  end;
  if first_revision = second_revision then raise exception 'Revision did not change'; end if;
  begin
    perform public.save_library_backup('00000000-0000-4000-8000-000000000221', '{"test":"stale"}', first_revision);
    raise exception 'Stale write succeeded';
  exception when raise_exception then
    if sqlerrm <> 'RZM_BACKUP_CONFLICT' then raise; end if;
  end;
  select data->>'test' into stored from public.library_backups;
  if stored <> 'second' then raise exception 'Stale write overwrote the backup'; end if;
  begin
    perform public.save_library_backup('00000000-0000-4000-8000-000000000222', '{}', second_revision);
    raise exception 'Wrong account write succeeded';
  exception when insufficient_privilege then null;
  end;
  if has_function_privilege('anon', 'public.save_library_backup(uuid,jsonb,timestamp with time zone)', 'execute') then
    raise exception 'Anonymous users can write backups';
  end if;
end;
$$;
rollback;
select 'backup_safe_write_passed' as result;
