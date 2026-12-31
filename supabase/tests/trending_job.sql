-- Run after 031 in a transaction against an isolated project; uses synthetic data.
do $$
declare issued text;
begin
  if public.consume_rzm_trending_token('invalid') then raise exception 'Invalid token accepted'; end if;
  issued := public.issue_rzm_trending_token();
  if not public.consume_rzm_trending_token(issued) then raise exception 'Valid token rejected'; end if;
  if public.consume_rzm_trending_token(issued) then raise exception 'Used token accepted again'; end if;
  if has_function_privilege('anon', 'public.consume_rzm_trending_token(text)', 'execute')
     or has_function_privilege('service_role', 'public.issue_rzm_trending_token()', 'execute')
     or has_function_privilege('authenticated', 'public.replace_trending_week(text,date,jsonb)', 'execute') then
    raise exception 'Public role can access an internal function';
  end if;
  if has_table_privilege('anon', 'public.rzm_trending_job_tokens', 'select')
     or has_table_privilege('authenticated', 'public.rzm_trending_job_tokens', 'select') then
    raise exception 'Job tokens are exposed';
  end if;
end;
$$;
set local role service_role;
do $$
declare valid_rows jsonb; duplicate_rows jsonb; n integer;
begin
  select jsonb_agg(jsonb_build_object('video_id','fake-' || i,'title','Test ' || i,'rank',i))
    into valid_rows from generate_series(1,20) i;
  perform public.replace_trending_week('XZ', current_date, valid_rows);
  select jsonb_agg(jsonb_build_object('video_id','duplicate','title','Test','rank',i))
    into duplicate_rows from generate_series(1,20) i;
  begin
    perform public.replace_trending_week('XZ', current_date, duplicate_rows);
    raise exception 'Duplicate chart succeeded';
  exception when unique_violation then null;
  end;
  select count(*) into n from public.trending_weekly where region='XZ' and week_start=current_date;
  if n <> 20 then raise exception 'Failed update erased the previous chart'; end if;
end;
$$;
reset role;
