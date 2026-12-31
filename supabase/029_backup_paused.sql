-- Pause automatic library backup until per-device consent is available.
-- This protects local libraries when users sign in to a fresh server.
create or replace function public.backup_upload_allowed()
returns boolean language sql stable security definer set search_path = '' as $$
  select false;
$$;
revoke all on function public.backup_upload_allowed() from public, anon;
grant execute on function public.backup_upload_allowed() to authenticated;
