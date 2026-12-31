-- Install after 007_trending.sql. Configure the project's URL below when deploying.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- pg_net queues request headers where database roles may see them. Use a
-- short-lived, single-use token instead of putting a long-lived secret there.
create table if not exists public.rzm_trending_job_tokens (
  token text primary key,
  expires_at timestamptz not null
);
alter table public.rzm_trending_job_tokens enable row level security;
revoke all on public.rzm_trending_job_tokens from public, anon, authenticated;

create or replace function public.issue_rzm_trending_token()
returns text language plpgsql security definer set search_path = '' as $$
declare v_token text;
begin
  delete from public.rzm_trending_job_tokens where expires_at <= clock_timestamp();
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.rzm_trending_job_tokens(token, expires_at)
  values (v_token, clock_timestamp() + interval '5 minutes');
  return v_token;
end;
$$;
revoke all on function public.issue_rzm_trending_token() from public, anon, authenticated, service_role;

create or replace function public.consume_rzm_trending_token(p_token text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_token text;
begin
  delete from public.rzm_trending_job_tokens
  where token = p_token and expires_at > clock_timestamp() returning token into v_token;
  return v_token is not null;
end;
$$;
revoke all on function public.consume_rzm_trending_token(text) from public, anon, authenticated;
grant execute on function public.consume_rzm_trending_token(text) to service_role;

-- The old chart remains intact if validation or insertion fails.
create or replace function public.replace_trending_week(p_region text, p_week date, p_rows jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare n integer;
begin
  if p_region is null or p_region !~ '^[A-Z]{2}$' or p_week is null or p_rows is null or jsonb_typeof(p_rows) <> 'array'
     or jsonb_array_length(p_rows) not between 20 and 100 then
    raise exception 'Invalid chart';
  end if;
  delete from public.trending_weekly where region = p_region and week_start = p_week;
  insert into public.trending_weekly (region, week_start, video_id, title, artist, thumb, rank, views, fetched_at)
  select p_region, p_week, r.video_id, r.title, r.artist, r.thumb, r.rank, null, clock_timestamp()
  from jsonb_to_recordset(p_rows) as r(video_id text, title text, artist text, thumb text, rank integer);
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.replace_trending_week(text, date, jsonb) from public, anon, authenticated;
grant execute on function public.replace_trending_week(text, date, jsonb) to service_role;

select cron.unschedule('rzm-trending-daily')
where exists (select 1 from cron.job where jobname = 'rzm-trending-daily');
select cron.schedule('rzm-trending-daily', '23 2 * * *', $job$
  with issued as materialized (select public.issue_rzm_trending_token() as token)
  select net.http_post(
    url := 'https://ybqkbvfaiwxnbbwsiges.supabase.co/functions/v1/trending-sync',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-rzm-cron-token', issued.token),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  ) from issued;
$job$);
