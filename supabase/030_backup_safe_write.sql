-- Old clients may write directly to the table, so remove that path entirely.
-- New clients must register explicit consent and use the guarded RPC below.
revoke insert, update on public.library_backups from authenticated;
revoke insert (data, updated_at), update (data, updated_at) on public.library_backups from authenticated;
create table if not exists public.backup_account_consents (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled_at timestamptz not null default now()
);
alter table public.backup_account_consents enable row level security;
revoke all on public.backup_account_consents from public, anon, authenticated;

create or replace function public.enable_library_backup(p_account_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_account_id is null or auth.uid() <> p_account_id then
    raise exception 'RZM_BACKUP_ACCOUNT_CHANGED' using errcode = '42501';
  end if;
  insert into public.backup_account_consents(user_id) values (p_account_id)
  on conflict (user_id) do nothing;
end;
$$;
revoke all on function public.enable_library_backup(uuid) from public, anon;
grant execute on function public.enable_library_backup(uuid) to authenticated;

create or replace function public.backup_upload_allowed()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.backup_account_consents where user_id = auth.uid()
  ) and not exists (
    select 1 from public.backup_upload_blocks where user_id = auth.uid()
  );
$$;
revoke all on function public.backup_upload_allowed() from public, anon;
grant execute on function public.backup_upload_allowed() to authenticated;

-- Backup-only playlist covers are private, unlike public profile images.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('library-backup-covers', 'library-backup-covers', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "backup covers: read own" on storage.objects;
create policy "backup covers: read own" on storage.objects for select to authenticated
  using (bucket_id = 'library-backup-covers' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "backup covers: insert own" on storage.objects;
create policy "backup covers: insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'library-backup-covers' and (storage.foldername(name))[1] = auth.uid()::text
              and (select public.backup_upload_allowed()));
drop policy if exists "backup covers: update own" on storage.objects;
create policy "backup covers: update own" on storage.objects for update to authenticated
  using (bucket_id = 'library-backup-covers' and (storage.foldername(name))[1] = auth.uid()::text
         and (select public.backup_upload_allowed()))
  with check (bucket_id = 'library-backup-covers' and (storage.foldername(name))[1] = auth.uid()::text
              and (select public.backup_upload_allowed()));
drop policy if exists "backup covers: delete own" on storage.objects;
create policy "backup covers: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'library-backup-covers' and (storage.foldername(name))[1] = auth.uid()::text);

-- Compare-and-swap prevents another device's newer backup being overwritten.
create or replace function public.save_library_backup(
  p_account_id uuid, p_data jsonb, p_expected_updated_at timestamptz
) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare v_updated_at timestamptz;
begin
  if auth.uid() is null or p_account_id is null or auth.uid() <> p_account_id then
    raise exception 'RZM_BACKUP_ACCOUNT_CHANGED' using errcode = '42501';
  end if;
  if not public.backup_upload_allowed() then
    raise exception 'RZM_BACKUP_NOT_ENABLED' using errcode = '42501';
  end if;
  if p_expected_updated_at is null then
    insert into public.library_backups (user_id, data, updated_at)
    values (p_account_id, p_data, clock_timestamp())
    on conflict (user_id) do nothing
    returning updated_at into v_updated_at;
  else
    update public.library_backups set data = p_data, updated_at = clock_timestamp()
    where user_id = auth.uid() and updated_at = p_expected_updated_at
    returning updated_at into v_updated_at;
  end if;
  if v_updated_at is null then
    raise exception 'RZM_BACKUP_CONFLICT' using errcode = 'P0001';
  end if;
  return v_updated_at;
end;
$$;
revoke all on function public.save_library_backup(uuid, jsonb, timestamptz) from public, anon;
grant execute on function public.save_library_backup(uuid, jsonb, timestamptz) to authenticated;
