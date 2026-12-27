-- 0016: lets the admin create offline students again.
-- Supabase Auth adds app_metadata.created_by_admin just AFTER inserting the user, in the same transaction,
-- so the sign-up trigger could not see it and refused every admin-created account.
-- Offline (…@s.biotechhome.invalid) accounts are now checked at commit, when the flag is known.
begin;
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_name   text;
  v_mobile text;
begin
  if coalesce(new.raw_app_meta_data ->> 'created_by_admin', '') = 'true' then
    return new;
  end if;
  if lower(coalesce(new.email, '')) like '%@s.biotechhome.invalid' then
    return new;  -- verified by check_offline_user() at commit
  end if;

  v_name   := btrim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  v_mobile := coalesce(new.raw_user_meta_data ->> 'mobile', '');

  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'Full name is required (2 to 80 characters)' using errcode = '22023';
  end if;
  if v_mobile !~ '^01[3-9][0-9]{8}$' then
    raise exception 'A valid 11-digit mobile number is required' using errcode = '22023';
  end if;
  if lower(coalesce(new.email, '')) <> v_mobile || '@m.biotechhome.invalid' then
    raise exception 'Sign-up must use the mobile-number login' using errcode = '22023';
  end if;

  insert into public.profiles (id, role, student_type, full_name, mobile, status)
  values (new.id, 'student', 'online', v_name, v_mobile, 'pending');
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

create or replace function public.check_offline_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if lower(coalesce(new.email, '')) like '%@s.biotechhome.invalid'
     and exists (select 1 from auth.users u where u.id = new.id
                 and coalesce(u.raw_app_meta_data ->> 'created_by_admin', '') <> 'true') then
    raise exception 'Offline accounts can only be created by an admin' using errcode = '42501';
  end if;
  return null;
end;
$$;
revoke all on function public.check_offline_user() from public, anon, authenticated;

do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'on_auth_user_created_check' and tgrelid = 'auth.users'::regclass) then
    create constraint trigger on_auth_user_created_check
      after insert on auth.users deferrable initially deferred
      for each row execute function public.check_offline_user();
  end if;
end $$;
commit;
