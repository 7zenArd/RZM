-- Server-side upload opt-out. A blocked account can still read its own backup,
-- but existing clients cannot upload the shared local library for that account.
create table if not exists public.backup_upload_blocks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.backup_upload_blocks enable row level security;
revoke all on public.backup_upload_blocks from public, anon, authenticated;

create or replace function public.backup_upload_allowed()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and not exists (
    select 1 from public.backup_upload_blocks where user_id = auth.uid()
  );
$$;
revoke all on function public.backup_upload_allowed() from public, anon;
grant execute on function public.backup_upload_allowed() to authenticated;

drop policy if exists rzm_backup_upload_allowed_insert on public.library_backups;
create policy rzm_backup_upload_allowed_insert on public.library_backups as restrictive
  for insert to authenticated with check ((select public.backup_upload_allowed()));

drop policy if exists rzm_backup_upload_allowed_update on public.library_backups;
create policy rzm_backup_upload_allowed_update on public.library_backups as restrictive
  for update to authenticated using ((select public.backup_upload_allowed()))
  with check ((select public.backup_upload_allowed()));
