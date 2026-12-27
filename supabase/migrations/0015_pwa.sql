-- 0015: small additions for the teacher PWA. Adds nothing public and deletes nothing.
begin;
-- 1) The admin may edit class time and photo path (RLS still decides who can update a row).
grant update (class_time, photo_path) on public.profiles to authenticated;

-- 2) Because of (1), stop students from changing those fields on their own row.
create or replace function public.profiles_guard_protected_columns()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.id           is distinct from old.id
    or new.role         is distinct from old.role
    or new.status       is distinct from old.status
    or new.student_type is distinct from old.student_type
    or new.student_code is distinct from old.student_code
    or new.mobile       is distinct from old.mobile
    or new.session_year is distinct from old.session_year
    or new.app_id       is distinct from old.app_id
    or new.class_time   is distinct from old.class_time
    or new.photo_path   is distinct from old.photo_path
    or new.created_at   is distinct from old.created_at
    then
      raise exception 'Only an admin may change this profile field' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.profiles_guard_protected_columns() from public, anon, authenticated;

-- 3) Lets the admin open a new session year from the PWA (needed to import an old year too).
create or replace function public.ensure_session(p_session integer)
returns integer language plpgsql security definer set search_path = public as $$
declare v integer;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if p_session not between 2020 and 2100 then raise exception 'Bad session' using errcode = '22023'; end if;
  insert into public.student_counters (session_year, next_no)
  values (p_session, coalesce((select max(app_id) from public.profiles where session_year = p_session), 0) + 1)
  on conflict (session_year) do nothing;
  select next_no into v from public.student_counters where session_year = p_session;
  return v;
end;
$$;
revoke all on function public.ensure_session(integer) from public, anon;
grant execute on function public.ensure_session(integer) to authenticated;
commit;
