-- 0017: online enrolment, live classes, device limits, page-image documents, DRM video ids, viewing log.
-- Adds new tables/columns/functions only; existing data is not changed. Every feature starts switched OFF.
begin;

-- 1) switches (public, contains no secrets)
create table if not exists public.app_settings(
  key text primary key check (key ~ '^[a-z_]{2,40}$'),
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now());
alter table public.app_settings enable row level security;
revoke all on public.app_settings from public, anon, authenticated;
grant select on public.app_settings to anon, authenticated;
grant insert, update on public.app_settings to authenticated;
grant all on public.app_settings to service_role;
drop policy if exists as_read on public.app_settings;
create policy as_read on public.app_settings for select to anon, authenticated using (true);
drop policy if exists as_ins on public.app_settings;
create policy as_ins on public.app_settings for insert to authenticated with check (public.is_admin());
drop policy if exists as_upd on public.app_settings;
create policy as_upd on public.app_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());
insert into public.app_settings(key,value) values
 ('enroll','{"on":false,"bkash":"","note":""}'),
 ('live','{"on":false}'),
 ('devices','{"on":false,"max":2}'),
 ('single','{"on":false}'),
 ('strict_files','{"on":false}'),
 ('terms','{"version":1,"text":"১. এই কোর্সের ভিডিও, নোট ও ক্লাস শুধু আমার নিজের পড়ার জন্য।\n২. আমি এগুলো কপি, রেকর্ড, ডাউনলোড বা অন্য কাউকে শেয়ার করব না।\n৩. আমার আইডি ও পাসওয়ার্ড অন্য কাউকে দেব না।\n৪. নিয়ম ভাঙলে আমার কোর্স বন্ধ করে দেওয়া হতে পারে।"}')
on conflict (key) do nothing;
create or replace function public.setting_on(p text) returns boolean language sql stable security definer set search_path=public as
$$ select coalesce((select (value->>'on')::boolean from public.app_settings where key=p),false) $$;
revoke all on function public.setting_on(text) from public, anon, authenticated;
grant execute on function public.setting_on(text) to service_role;

-- 2) new content sources: DRM video id, and documents stored as page images
alter table public.course_item_files add column if not exists vdo_id text;
alter table public.course_item_files add column if not exists pages_path text;
alter table public.course_item_files add column if not exists page_count int;
alter table public.course_item_files drop constraint if exists cif_one_source;
alter table public.course_item_files add constraint cif_one_source check (num_nonnulls(youtube_id,file_path,bundle_path,vdo_id,pages_path)=1);
alter table public.course_item_files drop constraint if exists cif_vdo_fmt;
alter table public.course_item_files add constraint cif_vdo_fmt check (vdo_id is null or vdo_id ~ '^[A-Za-z0-9]{10,64}$');
alter table public.course_item_files drop constraint if exists cif_pages_fmt;
alter table public.course_item_files add constraint cif_pages_fmt check (pages_path is null or (pages_path ~ '^pages/[0-9a-f-]{36}$' and page_count between 1 and 2000));

-- 3) which courses are mine
create or replace function public.has_my_course(p_course uuid) returns boolean language sql stable security definer set search_path=public as
$$ select auth.uid() is not null and public.student_has_course(auth.uid(),p_course) $$;
revoke all on function public.has_my_course(uuid) from public, anon;
grant execute on function public.has_my_course(uuid) to authenticated, service_role;
create or replace function public.my_courses() returns table(id uuid,title text,description text,is_paid boolean,items int,expires_at timestamptz)
language sql stable security definer set search_path=public as $$
  select c.id,c.title,c.description,c.is_paid,(select count(*)::int from public.course_items i where i.course_id=c.id and i.is_active),
    case when not c.is_paid then null
      when exists(select 1 from public.course_access a where a.student_id=auth.uid() and a.course_id=c.id and a.expires_at is null) then null
      else greatest((select max(a.expires_at) from public.course_access a where a.student_id=auth.uid() and a.course_id=c.id),
        (select max(g.expires_at) from public.course_grants g where g.course_id=c.id and g.is_active and g.student_id=auth.uid())) end
  from public.courses c where c.is_active and auth.uid() is not null and public.student_has_course(auth.uid(),c.id) order by c.is_paid desc,c.created_at desc $$;
revoke all on function public.my_courses() from public, anon;
grant execute on function public.my_courses() to authenticated;

-- 4) devices, one-at-a-time viewing, log
create table if not exists public.student_devices(
  student_id uuid not null references public.profiles(id) on delete cascade, device_hash text not null, label text,
  created_at timestamptz not null default now(), last_seen timestamptz not null default now(), revoked boolean not null default false,
  primary key(student_id,device_hash));
create table if not exists public.active_views(
  student_id uuid primary key references public.profiles(id) on delete cascade, device_hash text not null, beat_at timestamptz not null default now());
create table if not exists public.content_log(
  id bigint generated always as identity primary key, student_id uuid references public.profiles(id) on delete cascade,
  item_id uuid references public.course_items(id) on delete set null, live_id uuid, device_hash text,
  event text not null check (event in ('open','live','device_limit','busy','too_fast','blocked','no_access')), at timestamptz not null default now());
create index if not exists content_log_student_idx on public.content_log(student_id,at desc);
create index if not exists content_log_at_idx on public.content_log(at desc);
create table if not exists public.page_usage(
  student_id uuid not null references public.profiles(id) on delete cascade, slot timestamptz not null, n int not null default 0, primary key(student_id,slot));
alter table public.student_devices enable row level security;
alter table public.active_views enable row level security;
alter table public.content_log enable row level security;
alter table public.page_usage enable row level security;
revoke all on public.student_devices,public.active_views,public.content_log,public.page_usage from public,anon,authenticated;
grant all on public.student_devices,public.active_views,public.content_log,public.page_usage to service_role;
grant select, update(revoked), delete on public.student_devices to authenticated;
grant select on public.content_log to authenticated;
drop policy if exists sd_admin on public.student_devices;
create policy sd_admin on public.student_devices for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists cl_admin on public.content_log;
create policy cl_admin on public.content_log for select to authenticated using (public.is_admin());

create or replace function public.view_gate(p_student uuid,p_device text,p_label text,p_take boolean,p_item uuid,p_live uuid) returns text
language plpgsql security definer set search_path=public as $$
declare h text; d public.student_devices; mx int; v public.active_views; res text:='ok';
begin
  perform pg_advisory_xact_lock(hashtextextended(p_student::text,17));
  if coalesce(p_device,'') !~ '^[A-Za-z0-9-]{20,64}$' then
    -- pages from before this update send no device id; they keep working until a device switch is turned on
    if public.setting_on('devices') or public.setting_on('single') then return 'need_device'; end if;
    insert into public.content_log(student_id,item_id,live_id,event) values(p_student,p_item,p_live,'open'); return 'ok'; end if;
  h:=encode(sha256(convert_to(p_student::text||p_device,'utf8')),'hex');
  select * into d from public.student_devices where student_id=p_student and device_hash=h;
  if found and d.revoked then res:='blocked';
  elsif not found then
    if public.setting_on('devices') then
      select greatest(1,coalesce((value->>'max')::int,2)) into mx from public.app_settings where key='devices';
      if (select count(*) from public.student_devices where student_id=p_student and not revoked)>=mx then res:='device_limit'; end if;
    end if;
    if res='ok' then insert into public.student_devices(student_id,device_hash,label) values(p_student,h,left(p_label,80)); end if;
  else update public.student_devices set last_seen=now() where student_id=p_student and device_hash=h; end if;
  if res='ok' and public.setting_on('single') then
    select * into v from public.active_views where student_id=p_student;
    if found and v.device_hash<>h and v.beat_at>now()-interval '75 seconds' and not coalesce(p_take,false) then res:='busy'; end if;
  end if;
  if res='ok' then insert into public.active_views values(p_student,h,now()) on conflict(student_id) do update set device_hash=excluded.device_hash,beat_at=now(); end if;
  insert into public.content_log(student_id,item_id,live_id,device_hash,event)
    values(p_student,p_item,p_live,h,case when res<>'ok' then res when p_live is not null then 'live' else 'open' end);
  return res;
end $$;
-- one document page: same device must still hold the view, and not faster than a person can read
create or replace function public.page_gate(p_student uuid,p_device text,p_count boolean) returns text
language plpgsql security definer set search_path=public as $$
declare h text; t int; s timestamptz:=date_trunc('minute',now());
begin
  if coalesce(p_device,'')='' and not p_count and not public.setting_on('devices') and not public.setting_on('single') then return 'ok'; end if;
  h:=encode(sha256(convert_to(p_student::text||coalesce(p_device,''),'utf8')),'hex');
  if not exists(select 1 from public.student_devices where student_id=p_student and device_hash=h and not revoked) then return 'blocked'; end if;
  if public.setting_on('single') and not exists(select 1 from public.active_views where student_id=p_student and device_hash=h) then return 'busy'; end if;
  if not p_count then return 'ok'; end if;
  insert into public.page_usage values(p_student,s,1) on conflict(student_id,slot) do update set n=page_usage.n+1;
  select sum(n) into t from public.page_usage where student_id=p_student and slot>now()-interval '10 minutes';
  if t>400 then
    if t%50=1 then insert into public.content_log(student_id,device_hash,event) values(p_student,h,'too_fast'); end if;
    return 'too_fast'; end if;
  if random()<0.01 then delete from public.page_usage where slot<now()-interval '1 day'; end if;
  return 'ok';
end $$;
revoke all on function public.view_gate(uuid,text,text,boolean,uuid,uuid), public.page_gate(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.view_gate(uuid,text,text,boolean,uuid,uuid), public.page_gate(uuid,text,boolean) to service_role;
create or replace function public.view_beat(p_device text) returns text language plpgsql security definer set search_path=public as $$
declare h text; me uuid:=auth.uid();
begin
  if me is null then return 'login'; end if;
  if public.is_admin() then return 'ok'; end if;
  h:=encode(sha256(convert_to(me::text||coalesce(p_device,''),'utf8')),'hex');
  if not exists(select 1 from public.profiles where id=me and status='active') or
     not exists(select 1 from public.student_devices where student_id=me and device_hash=h and not revoked) then return 'blocked'; end if;
  if public.setting_on('single') and exists(select 1 from public.active_views where student_id=me and device_hash<>h) then return 'busy'; end if;
  update public.active_views set beat_at=now() where student_id=me and device_hash=h;
  return 'ok';
end $$;
revoke all on function public.view_beat(text) from public,anon;
grant execute on function public.view_beat(text) to authenticated;

-- 5) live classes; the join link sits in its own admin-only table
create table if not exists public.live_classes(
  id uuid primary key default gen_random_uuid(), course_id uuid not null references public.courses(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160), starts_at timestamptz not null,
  minutes int not null default 60 check (minutes between 10 and 360), cancelled boolean not null default false,
  recording_item uuid references public.course_items(id) on delete set null, created_at timestamptz not null default now());
create index if not exists live_course_idx on public.live_classes(course_id,starts_at);
create table if not exists public.live_links(
  live_id uuid primary key references public.live_classes(id) on delete cascade, url text not null check (url ~ '^https://[^[:space:]]+$' and char_length(url) between 12 and 500));
alter table public.live_classes enable row level security;
alter table public.live_links enable row level security;
revoke all on public.live_classes,public.live_links from public,anon,authenticated;
grant select,insert,update,delete on public.live_classes,public.live_links to authenticated;
grant all on public.live_classes,public.live_links to service_role;
drop policy if exists lc_read on public.live_classes;
create policy lc_read on public.live_classes for select to authenticated using (public.is_admin() or public.has_my_course(course_id));
drop policy if exists lc_admin on public.live_classes;
create policy lc_admin on public.live_classes for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists ll_admin on public.live_links;
create policy ll_admin on public.live_links for all to authenticated using (public.is_admin()) with check (public.is_admin());
create or replace function public.join_live(p_live uuid,p_device text,p_label text,p_take boolean) returns jsonb
language plpgsql security definer set search_path=public as $$
declare c public.live_classes; g text; u text;
begin
  if auth.uid() is null then return '{"error":"login"}'; end if;
  select * into c from public.live_classes where id=p_live;
  if not found or c.cancelled then return '{"error":"not_found"}'; end if;
  if not public.is_admin() then
    if not public.setting_on('live') then return '{"error":"off"}'; end if;
    if not exists(select 1 from public.profiles where id=auth.uid() and status='active') then return '{"error":"blocked"}'; end if;
    if not public.student_has_course(auth.uid(),c.course_id) then
      insert into public.content_log(student_id,live_id,event) values(auth.uid(),p_live,'no_access'); return '{"error":"no_access"}'; end if;
    if now()<c.starts_at-interval '10 minutes' then return '{"error":"early"}'; end if;
    if now()>c.starts_at+make_interval(mins=>c.minutes) then return '{"error":"over"}'; end if;
    g:=public.view_gate(auth.uid(),p_device,p_label,p_take,null,p_live);
    if g<>'ok' then return jsonb_build_object('error',g); end if;
  end if;
  select url into u from public.live_links where live_id=p_live;
  if u is null then return '{"error":"no_link"}'; end if;
  return jsonb_build_object('url',u);
end $$;
revoke all on function public.join_live(uuid,text,text,boolean) from public,anon;
grant execute on function public.join_live(uuid,text,text,boolean) to authenticated;

-- 6) enrolment: the price and status are decided on the server
alter table public.payments add column if not exists terms_version int;
alter table public.payments add column if not exists terms_at timestamptz;
revoke insert on public.payments from authenticated;
revoke insert (student_id,course_id,amount_bdt,method,trx_id,sender_number,note) on public.payments from authenticated;
revoke update on public.payments from authenticated;
revoke update (status,note,reviewed_at,reviewed_by) on public.payments from authenticated;
create or replace function public.submit_payment(p_course uuid,p_sender text,p_trx text,p_terms boolean) returns text
language plpgsql security definer set search_path=public as $$
declare c public.courses; me public.profiles; t text:=upper(btrim(coalesce(p_trx,'')));
begin
  select * into me from public.profiles where id=auth.uid();
  if not found or me.role<>'student' or me.status='blocked' then return 'not_allowed'; end if;
  if not public.setting_on('enroll') then return 'off'; end if;
  if not coalesce(p_terms,false) then return 'terms'; end if;
  select * into c from public.courses where id=p_course and is_active and is_paid;
  if not found then return 'no_course'; end if;
  if coalesce(p_sender,'') !~ '^01[3-9][0-9]{8}$' then return 'sender'; end if;
  if t !~ '^[A-Z0-9]{8,14}$' then return 'trx'; end if;
  if exists(select 1 from public.payments where trx_id=t) then return 'trx_used'; end if;
  if (select count(*) from public.payments where student_id=me.id and status='pending')>=3 then return 'too_many'; end if;
  if exists(select 1 from public.payments where student_id=me.id and course_id=c.id and status='pending') then return 'waiting'; end if;
  insert into public.payments(student_id,course_id,amount_bdt,method,trx_id,sender_number,terms_version,terms_at)
  values(me.id,c.id,coalesce(c.price_bdt,0),'bkash',t,p_sender,(select (value->>'version')::int from public.app_settings where key='terms'),now());
  return 'ok';
exception when unique_violation then return 'trx_used';
end $$;
revoke all on function public.submit_payment(uuid,text,text,boolean) from public,anon;
grant execute on function public.submit_payment(uuid,text,text,boolean) to authenticated;
create or replace function public.review_payment(p_id uuid,p_ok boolean,p_expires timestamptz,p_note text) returns text
language plpgsql security definer set search_path=public as $$
declare p public.payments;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  select * into p from public.payments where id=p_id for update;
  if not found then return 'not_found'; end if;
  if p.status<>'pending' then return 'done'; end if;
  if p_ok and p_expires is not null and p_expires<=now() then return 'expiry'; end if;
  update public.payments set status=case when p_ok then 'approved' else 'rejected' end,note=left(p_note,300),reviewed_at=now(),reviewed_by=auth.uid() where id=p_id;
  if p_ok then
    update public.profiles set status='active' where id=p.student_id and status='pending';
    insert into public.course_access(student_id,course_id,expires_at) values(p.student_id,p.course_id,p_expires)
      on conflict(student_id,course_id) do update set expires_at=case when course_access.expires_at is null or excluded.expires_at is null then null else greatest(course_access.expires_at,excluded.expires_at) end,granted_at=now();
  end if;
  return 'ok';
end $$;
revoke all on function public.review_payment(uuid,boolean,timestamptz,text) from public,anon;
grant execute on function public.review_payment(uuid,boolean,timestamptz,text) to authenticated;

-- 7) progress
create table if not exists public.content_progress(
  student_id uuid not null references public.profiles(id) on delete cascade, item_id uuid not null references public.course_items(id) on delete cascade,
  pct int not null default 0 check (pct between 0 and 100), at timestamptz not null default now(), primary key(student_id,item_id));
alter table public.content_progress enable row level security;
revoke all on public.content_progress from public,anon,authenticated;
grant select on public.content_progress to authenticated;
grant all on public.content_progress to service_role;
drop policy if exists cp_read on public.content_progress;
create policy cp_read on public.content_progress for select to authenticated using (student_id=auth.uid() or public.is_admin());
create or replace function public.set_progress(p_item uuid,p_pct int) returns void language plpgsql security definer set search_path=public as $$
begin
  if public.is_admin() or not exists(select 1 from public.course_items i where i.id=p_item and i.is_active and public.student_has_course(auth.uid(),i.course_id)) then return; end if;
  insert into public.content_progress values(auth.uid(),p_item,least(100,greatest(0,p_pct)),now())
  on conflict(student_id,item_id) do update set pct=greatest(content_progress.pct,excluded.pct),at=now();
end $$;
revoke all on function public.set_progress(uuid,int) from public,anon;
grant execute on function public.set_progress(uuid,int) to authenticated;

-- 8) alerts for the teacher
create or replace function public.security_report(p_days int) returns table(student_id uuid,full_name text,code text,mobile text,opens bigint,devices bigint,denied bigint,too_fast bigint,last_at timestamptz)
language plpgsql stable security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  return query select p.id,p.full_name,p.student_code,p.mobile,count(*) filter (where l.event in ('open','live')),
    (select count(*) from public.student_devices d where d.student_id=p.id and not d.revoked),
    count(*) filter (where l.event in ('device_limit','busy','blocked','no_access')),count(*) filter (where l.event='too_fast'),max(l.at)
  from public.content_log l join public.profiles p on p.id=l.student_id where l.at>now()-make_interval(days=>least(90,greatest(1,p_days)))
  group by p.id order by 8 desc,7 desc,5 desc limit 500;
end $$;
revoke all on function public.security_report(int) from public,anon;
grant execute on function public.security_report(int) to authenticated;
commit;
