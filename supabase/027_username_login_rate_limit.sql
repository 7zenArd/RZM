-- Limit password checks made through username sign-in. Supabase Auth's own
-- rate limit does not apply to an arbitrary database RPC.
create table if not exists public.username_login_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  attempts integer not null check (attempts >= 0),
  window_started_at timestamptz not null
);

alter table public.username_login_attempts enable row level security;
revoke all on public.username_login_attempts from public, anon, authenticated;

create or replace function public.login_email(p_username text, p_password text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_email text;
  v_hash text;
  v_attempts integer;
begin
  if p_username is null or p_password is null or length(p_password) > 72
     or lower(p_username) !~ '^[a-z0-9_.]{3,20}$' then
    return null;
  end if;

  select u.id, u.email, u.encrypted_password into v_id, v_email, v_hash
  from public.profiles p join auth.users u on u.id = p.id
  where p.username = lower(p_username);
  if v_hash is null or v_hash = '' then
    return null;
  end if;

  insert into public.username_login_attempts as attempts (user_id, attempts, window_started_at)
  values (v_id, 1, now())
  on conflict (user_id) do update set
    attempts = case when attempts.window_started_at <= now() - interval '15 minutes'
      then 1 else attempts.attempts + 1 end,
    window_started_at = case when attempts.window_started_at <= now() - interval '15 minutes'
      then now() else attempts.window_started_at end
  returning attempts.attempts into v_attempts;

  if v_attempts > 5 then
    return null;
  end if;
  if extensions.crypt(p_password, v_hash) = v_hash then
    delete from public.username_login_attempts where user_id = v_id;
    return v_email;
  end if;
  return null;
end;
$$;

revoke all on function public.login_email(text, text) from public;
grant execute on function public.login_email(text, text) to anon, authenticated;
