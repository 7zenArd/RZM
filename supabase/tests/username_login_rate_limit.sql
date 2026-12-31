-- Run only on an isolated test project after applying the RZM migrations.
-- All fixtures and attempts are rolled back.
begin;

insert into auth.users (id, email, encrypted_password, raw_user_meta_data, raw_app_meta_data)
values (
  '00000000-0000-4000-8000-000000000123',
  'rzm-test@example.invalid',
  extensions.crypt('testing-123', extensions.gen_salt('bf')),
  '{"username":"rzm_test_user"}'::jsonb,
  '{"provider":"email","providers":["email"]}'::jsonb
);

do $$
begin
  for i in 1..5 loop
    if public.login_email('rzm_test_user', 'wrong') is not null then
      raise exception 'Wrong password was accepted';
    end if;
  end loop;
  if public.login_email('rzm_test_user', 'testing-123') is not null then
    raise exception 'Login was not rate-limited';
  end if;
  update public.username_login_attempts
    set window_started_at = now() - interval '16 minutes'
    where user_id = '00000000-0000-4000-8000-000000000123';
  if public.login_email('rzm_test_user', 'testing-123') is distinct from 'rzm-test@example.invalid' then
    raise exception 'Valid login was rejected after the limit expired';
  end if;
  if has_table_privilege('anon', 'public.username_login_attempts', 'select') then
    raise exception 'Login-attempt data is readable anonymously';
  end if;
end;
$$;

rollback;
