-- 0021: a paid course can be split into slots. A student buys any slots with one bKash payment; the teacher approves;
-- only those slots open. Adds new tables/functions and replaces three functions so that approving a slot payment never
-- opens the whole course. Existing data is not changed. Run after 0020. Safe to run again.
begin;

-- 1) tables. Name, summary and price are public. The lessons and questions sit in slot_content, which no student can read.
create table if not exists public.course_slots(
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  code text not null check (code ~ '^[a-z0-9_-]{2,60}$'),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  summary text check (char_length(summary)<=500),
  price_bdt int check (price_bdt between 1 and 100000),          -- null = not on sale yet
  sort_order int not null default 0, is_active boolean not null default true,
  created_at timestamptz not null default now(), unique(course_id,code));
create table if not exists public.slot_content(
  slot_id uuid primary key references public.course_slots(id) on delete cascade, body jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.slot_access(
  student_id uuid not null references public.profiles(id) on delete cascade, slot_id uuid not null references public.course_slots(id) on delete cascade,
  expires_at timestamptz, granted_at timestamptz not null default now(), primary key(student_id,slot_id));
create index if not exists slot_access_slot_idx on public.slot_access(slot_id);
-- title and price are copied here, so an old payment still reads correctly after a slot is changed or deleted
create table if not exists public.payment_slots(
  id bigint generated always as identity primary key, payment_id uuid not null references public.payments(id) on delete cascade,
  slot_id uuid references public.course_slots(id) on delete set null, title text not null, price_bdt int not null, unique(payment_id,slot_id));
create index if not exists payment_slots_slot_idx on public.payment_slots(slot_id);
create table if not exists public.slot_progress(
  student_id uuid not null references public.profiles(id) on delete cascade, slot_id uuid not null references public.course_slots(id) on delete cascade,
  pct int not null default 0 check (pct between 0 and 100), best int check (best between 0 and 100), tests int not null default 0 check (tests between 0 and 100000),
  at timestamptz not null default now(), primary key(student_id,slot_id));
create index if not exists slot_progress_slot_idx on public.slot_progress(slot_id);
alter table public.course_items add column if not exists slot_id uuid references public.course_slots(id) on delete set null;
create index if not exists course_items_slot_idx on public.course_items(slot_id);

do $$ declare t text; begin
  foreach t in array array['course_slots','slot_content','slot_access','payment_slots','slot_progress'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant all on public.%I to service_role',t);
    execute format('drop policy if exists admin_all on public.%I',t);
    execute format('create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())',t);
  end loop; end $$;
grant select on public.course_slots to anon;
grant select,insert,update,delete on public.course_slots,public.slot_content,public.slot_access to authenticated;
grant select on public.payment_slots,public.slot_progress to authenticated;
drop policy if exists cs_read on public.course_slots;
create policy cs_read on public.course_slots for select to anon,authenticated
  using (is_active and exists(select 1 from public.courses c where c.id=course_id and c.is_active));
drop policy if exists sa_own on public.slot_access;
create policy sa_own on public.slot_access for select to authenticated using (student_id=auth.uid());
drop policy if exists ps_own on public.payment_slots;
create policy ps_own on public.payment_slots for select to authenticated using (exists(select 1 from public.payments p where p.id=payment_id and p.student_id=auth.uid()));
drop policy if exists sp_own on public.slot_progress;
create policy sp_own on public.slot_progress for select to authenticated using (student_id=auth.uid());

-- 2) who may open what
create or replace function public.student_has_slot(p_student uuid,p_slot uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.profiles p join public.course_slots s on s.id=p_slot where p.id=p_student and p.status='active' and (
    exists(select 1 from public.slot_access a where a.student_id=p_student and a.slot_id=p_slot and (a.expires_at is null or a.expires_at>now()))
    or public.student_has_course(p_student,s.course_id))) $$;
create or replace function public.has_my_slot(p_slot uuid) returns boolean language sql stable security definer set search_path=public as
$$ select auth.uid() is not null and public.student_has_slot(auth.uid(),p_slot) $$;
-- the content-access Edge Function calls this one, so files and videos follow the slot without changing that function
create or replace function public.student_can_open(p_student uuid,p_item uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.course_items i where i.id=p_item and case when i.slot_id is null then public.student_has_course(p_student,i.course_id) else public.student_has_slot(p_student,i.slot_id) end)
      or exists(select 1 from public.class_backups b where b.item_id=p_item and public.backup_open(p_student,b)) $$;
create or replace function public.set_progress(p_item uuid,p_pct int) returns void language plpgsql security definer set search_path=public as $$
begin
  if public.is_admin() or not exists(select 1 from public.course_items i where i.id=p_item and i.is_active and public.student_can_open(auth.uid(),i.id)) then return; end if;
  insert into public.content_progress values(auth.uid(),p_item,least(100,greatest(0,p_pct)),now())
  on conflict(student_id,item_id) do update set pct=greatest(content_progress.pct,excluded.pct),at=now();
end $$;
-- titles of files inside a slot are hidden from everyone who has not bought it
drop policy if exists ci_slot_anon on public.course_items;
create policy ci_slot_anon on public.course_items as restrictive for select to anon using (slot_id is null);
drop policy if exists ci_slot_auth on public.course_items;
create policy ci_slot_auth on public.course_items as restrictive for select to authenticated using (slot_id is null or public.is_admin() or public.has_my_slot(slot_id));

create or replace function public.my_slots() returns table(id uuid,course_id uuid,course_title text,title text,summary text,expires_at timestamptz,pct int,best int)
language sql stable security definer set search_path=public as $$
  select s.id,s.course_id,c.title,s.title,s.summary,case when public.student_has_course(auth.uid(),s.course_id) then null else a.expires_at end,coalesce(g.pct,0),g.best
  from public.course_slots s join public.courses c on c.id=s.course_id
  left join public.slot_access a on a.slot_id=s.id and a.student_id=auth.uid()
  left join public.slot_progress g on g.slot_id=s.id and g.student_id=auth.uid()
  where auth.uid() is not null and (s.is_active or a.slot_id is not null) and public.student_has_slot(auth.uid(),s.id) order by c.created_at desc,s.sort_order $$;

-- lessons, questions and answers leave the database only through here
create or replace function public.open_slot(p_slot uuid,p_device text,p_label text,p_take boolean) returns jsonb
language plpgsql security definer set search_path=public as $$
declare s public.course_slots; me public.profiles; g text;
begin
  select * into me from public.profiles where id=auth.uid();
  if not found then return '{"error":"login"}'; end if;
  select * into s from public.course_slots where id=p_slot;
  if not found then return '{"error":"not_found"}'; end if;
  if not public.is_admin() then
    if me.status='blocked' then return '{"error":"blocked"}'; end if;
    if not public.student_has_slot(me.id,p_slot) then
      insert into public.content_log(student_id,event) values(me.id,'no_access');
      return jsonb_build_object('error','no_access','course',s.course_id); end if;
    g:=public.view_gate(me.id,p_device,p_label,p_take,null,null);
    if g<>'ok' then return jsonb_build_object('error',g); end if;
  end if;
  return jsonb_build_object('id',s.id,'course',s.course_id,'title',s.title,'summary',s.summary,
    'mark',concat_ws(' · ',me.full_name,me.student_code,case when me.mobile is not null then left(me.mobile,3)||'****'||right(me.mobile,3) end),
    'items',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'title',i.title,'kind',i.kind) order by i.sort_order,i.created_at),'[]') from public.course_items i where i.slot_id=s.id and i.is_active),
    'body',coalesce((select body from public.slot_content where slot_id=s.id),'{}'::jsonb));
end $$;
create or replace function public.save_slot_progress(p_slot uuid,p_pct int,p_best int,p_tests int) returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or public.is_admin() or not public.student_has_slot(auth.uid(),p_slot) then return; end if;
  insert into public.slot_progress values(auth.uid(),p_slot,least(100,greatest(0,coalesce(p_pct,0))),case when p_best is not null then least(100,greatest(0,p_best)) end,least(100000,greatest(0,coalesce(p_tests,0))),now())
  on conflict(student_id,slot_id) do update set pct=greatest(slot_progress.pct,excluded.pct),best=greatest(slot_progress.best,excluded.best),tests=greatest(slot_progress.tests,excluded.tests),at=now();
end $$;

-- 3) buying: the total is added up here, never taken from the browser
create or replace function public.submit_slots(p_course uuid,p_slots uuid[],p_sender text,p_trx text,p_terms boolean) returns text
language plpgsql security definer set search_path=public as $$
declare me public.profiles; ids uuid[]; t text:=upper(btrim(coalesce(p_trx,''))); total int; n int; pid uuid;
begin
  select * into me from public.profiles where id=auth.uid();
  if not found or me.role<>'student' or me.status='blocked' then return 'not_allowed'; end if;
  if not public.setting_on('enroll') then return 'off'; end if;
  if not coalesce(p_terms,false) then return 'terms'; end if;
  select array_agg(distinct x) into ids from unnest(p_slots) x;
  if ids is null or cardinality(ids)>100 then return 'no_slot'; end if;
  select count(*),sum(s.price_bdt) into n,total from public.course_slots s join public.courses c on c.id=s.course_id and c.is_active and c.is_paid
    where s.id=any(ids) and s.course_id=p_course and s.is_active and s.price_bdt is not null;
  if n<>cardinality(ids) then return 'no_slot'; end if;
  if coalesce(p_sender,'') !~ '^01[3-9][0-9]{8}$' then return 'sender'; end if;
  if t !~ '^[A-Z0-9]{8,14}$' then return 'trx'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me.id::text,21));
  if exists(select 1 from public.payments where trx_id=t) then return 'trx_used'; end if;
  if (select count(*) from public.payments where student_id=me.id and status='pending')>=3 then return 'too_many'; end if;
  if exists(select 1 from unnest(ids) x where public.student_has_slot(me.id,x)) then return 'owned'; end if;
  if exists(select 1 from public.payments p join public.payment_slots k on k.payment_id=p.id where p.student_id=me.id and p.status='pending' and k.slot_id=any(ids)) then return 'waiting'; end if;
  insert into public.payments(student_id,course_id,amount_bdt,method,trx_id,sender_number,terms_version,terms_at)
  values(me.id,p_course,total,'bkash',t,p_sender,(select (value->>'version')::int from public.app_settings where key='terms'),now()) returning id into pid;
  insert into public.payment_slots(payment_id,slot_id,title,price_bdt) select pid,s.id,s.title,s.price_bdt from public.course_slots s where s.id=any(ids) order by s.sort_order;
  return 'ok';
exception when unique_violation then return 'trx_used';
end $$;
-- same as in 0017, plus: a course without its own price can only be bought by slot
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
  if coalesce(c.price_bdt,0)<=0 and exists(select 1 from public.course_slots where course_id=c.id) then return 'no_course'; end if;
  if coalesce(p_sender,'') !~ '^01[3-9][0-9]{8}$' then return 'sender'; end if;
  if t !~ '^[A-Z0-9]{8,14}$' then return 'trx'; end if;
  if exists(select 1 from public.payments where trx_id=t) then return 'trx_used'; end if;
  if (select count(*) from public.payments where student_id=me.id and status='pending')>=3 then return 'too_many'; end if;
  if exists(select 1 from public.payments p where p.student_id=me.id and p.course_id=c.id and p.status='pending' and not exists(select 1 from public.payment_slots k where k.payment_id=p.id)) then return 'waiting'; end if;
  insert into public.payments(student_id,course_id,amount_bdt,method,trx_id,sender_number,terms_version,terms_at)
  values(me.id,c.id,coalesce(c.price_bdt,0),'bkash',t,p_sender,(select (value->>'version')::int from public.app_settings where key='terms'),now());
  return 'ok';
exception when unique_violation then return 'trx_used';
end $$;
-- same as in 0017, plus: a slot payment opens only its own slots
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
    if exists(select 1 from public.payment_slots where payment_id=p_id) then
      insert into public.slot_access(student_id,slot_id,expires_at) select p.student_id,k.slot_id,p_expires from public.payment_slots k where k.payment_id=p_id and k.slot_id is not null
        on conflict(student_id,slot_id) do update set expires_at=case when slot_access.expires_at is null or excluded.expires_at is null then null else greatest(slot_access.expires_at,excluded.expires_at) end,granted_at=now();
    else
      insert into public.course_access(student_id,course_id,expires_at) values(p.student_id,p.course_id,p_expires)
        on conflict(student_id,course_id) do update set expires_at=case when course_access.expires_at is null or excluded.expires_at is null then null else greatest(course_access.expires_at,excluded.expires_at) end,granted_at=now();
    end if;
  end if;
  return 'ok';
end $$;

-- 4) the teacher loads a slot file (.json). A new course starts hidden; names and prices already edited in the panel are kept.
create or replace function public.import_slots(p jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare cid uuid; s jsonb; sid uuid; n int:=0; t text:=btrim(coalesce(p->'course'->>'title',''));
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  if t='' or jsonb_typeof(p->'slots') is distinct from 'array' then return '{"error":"format"}'; end if;
  select course_id into cid from public.course_slots where code in (select x->>'code' from jsonb_array_elements(p->'slots') x) limit 1;
  if cid is null then select id into cid from public.courses where title=t and is_paid limit 1; end if;
  if cid is null then insert into public.courses(title,description,is_paid,price_bdt,is_active) values(t,nullif(btrim(p->'course'->>'description'),''),true,null,false) returning id into cid; end if;
  for s in select * from jsonb_array_elements(p->'slots') loop
    insert into public.course_slots(course_id,code,title,summary,sort_order) values(cid,s->>'code',s->>'title',s->>'summary',coalesce((s->>'sort')::int,0))
      on conflict(course_id,code) do update set code=excluded.code returning id into sid;
    insert into public.slot_content(slot_id,body) values(sid,s->'body') on conflict(slot_id) do update set body=excluded.body,updated_at=now();
    n:=n+1;
  end loop;
  return jsonb_build_object('course',cid,'slots',n);
end $$;

revoke all on function public.student_has_slot(uuid,uuid),public.student_can_open(uuid,uuid) from public,anon,authenticated;
grant execute on function public.student_has_slot(uuid,uuid),public.student_can_open(uuid,uuid) to service_role;
revoke all on function public.has_my_slot(uuid),public.my_slots(),public.open_slot(uuid,text,text,boolean),public.save_slot_progress(uuid,int,int,int),public.submit_slots(uuid,uuid[],text,text,boolean),public.import_slots(jsonb) from public,anon;
grant execute on function public.has_my_slot(uuid),public.my_slots(),public.open_slot(uuid,text,text,boolean),public.save_slot_progress(uuid,int,int,int),public.submit_slots(uuid,uuid[],text,text,boolean),public.import_slots(jsonb) to authenticated;
commit;
