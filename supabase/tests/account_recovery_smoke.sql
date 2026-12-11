-- Run only after the account recovery migration exists. This transaction
-- rolls back every synthetic row and password change, including successful tests.
begin;

do $test$
declare
  test_id uuid;
  link_code text;
  reset_code text;
  destination bigint;
  result_count integer;
begin
  if has_function_privilege('anon', 'public.complete_password_reset(text,text)', 'EXECUTE') or
     has_function_privilege('anon', 'public.issue_password_reset_code(text)', 'EXECUTE') or
     has_schema_privilege('anon', 'private', 'USAGE') then
    raise exception 'Recovery privilege boundary is open';
  end if;
  if exists (select 1 from public.profiles where npm = '9999999999') then
    raise exception 'Synthetic NPM is already in use';
  end if;

  insert into public.profiles(full_name, nickname, npm)
    values ('Temporary recovery test', 'Temporary', '9999999999') returning id into test_id;
  insert into public.user_credentials(profile_id, password_hash)
    values (test_id, extensions.crypt('synthetic-old-password', extensions.gen_salt('bf')));

  link_code := public.issue_telegram_link_code('9999999999', 'synthetic-old-password');
  if length(link_code) is distinct from 48 then raise exception 'Link token missing'; end if;
  if not public.confirm_telegram_link_code(link_code, 990000000001, 990000000001) then
    raise exception 'Private chat link failed';
  end if;
  if public.confirm_telegram_link_code(link_code, 990000000001, 990000000001) then
    raise exception 'Link token was reused';
  end if;

  select code, chat_id into reset_code, destination
    from public.issue_password_reset_code('9999999999');
  if length(reset_code) is distinct from 48 or destination is distinct from 990000000001 then
    raise exception 'Reset did not target the private chat';
  end if;
  if public.complete_password_reset(reset_code, 'synthetic-new-password') is distinct from destination then
    raise exception 'Password change failed';
  end if;
  if public.complete_password_reset(reset_code, 'synthetic-new-password') is not null then
    raise exception 'Reset token was reused';
  end if;
  select count(*) into result_count from public.login_app_user('9999999999', 'synthetic-new-password');
  if result_count <> 1 then raise exception 'New password cannot sign in'; end if;
  select count(*) into result_count from public.login_app_user('9999999999', 'synthetic-old-password');
  if result_count <> 0 then raise exception 'Old password still signs in'; end if;
end;
$test$;

rollback;
