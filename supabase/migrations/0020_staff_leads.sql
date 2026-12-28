-- 0020: assistant/evaluator login, interest form with seat limit, student stories (with consent), referrals, income-expense ledger.
-- Adds new tables/columns/functions/policies only; existing data is not changed. Everything starts switched OFF.
begin;
insert into public.app_settings(key,value) values('leads','{"on":false,"trial":true,"offers":[["HSC ICT ব্যাচ",0],["জীববিজ্ঞান বুস্টার কোর্স",0]]}') on conflict(key) do nothing;
alter table public.student_info add column if not exists referred_by uuid;  -- no foreign key on purpose: a second link to profiles would make the app's joins ambiguous
alter table public.student_info add column if not exists refer_reward date;

create table if not exists public.staff(
  user_id uuid primary key references public.profiles(id) on delete cascade, kind text not null check (kind in ('assistant','evaluator')),
  is_active boolean not null default true, created_at timestamptz not null default now());
create table if not exists public.staff_log(
  id bigint generated always as identity primary key, staff_id uuid references public.profiles(id) on delete set null, tbl text not null, student_id uuid,
  was jsonb, now_is jsonb, at timestamptz not null default now());
create index if not exists staff_log_at_idx on public.staff_log(at desc);
create table if not exists public.leads(
  id uuid primary key default gen_random_uuid(), offer text not null, name text not null check (char_length(btrim(name)) between 2 and 80),
  mobile text not null check (mobile ~ '^01[3-9][0-9]{8}$'), guardian_mobile text check (guardian_mobile is null or guardian_mobile ~ '^01[3-9][0-9]{8}$'),
  college text, note text, ref text, trial boolean not null default false, status text not null default 'new' check (status in ('new','called','trial','waiting','joined','no')),
  remark text, created_at timestamptz not null default now(), unique(mobile,offer));
create table if not exists public.ledger(
  id uuid primary key default gen_random_uuid(), on_date date not null default current_date, kind text not null check (kind in ('in','out')),
  category text not null, amount int not null check (amount between 1 and 10000000), note text, created_at timestamptz not null default now());
create table if not exists public.stories(
  student_id uuid primary key references public.profiles(id) on delete cascade, shown_name text not null, college text, body text not null check (char_length(btrim(body)) between 20 and 800),
  guardian_ok boolean not null check (guardian_ok), consent_at timestamptz not null default now(), status text not null default 'new' check (status in ('new','published','hidden')));
do $$ declare t text; begin
  foreach t in array array['staff','staff_log','leads','ledger','stories'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant all on public.%I to service_role',t);
    execute format('drop policy if exists admin_all on public.%I',t);
    execute format('create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())',t);
  end loop; end $$;
grant select on public.staff,public.staff_log to authenticated;
grant select,insert,update,delete on public.leads,public.ledger to authenticated;
grant select,update(status) on public.stories to authenticated;

-- staff: may read a year and write attendance / fees / marks. No delete, no profile change, no password change.
create or replace function public.staff_kind() returns text language sql stable security definer set search_path=public as $$
  select s.kind from public.staff s join public.profiles p on p.id=s.user_id and p.status<>'blocked' where s.user_id=auth.uid() and s.is_active $$;
revoke all on function public.staff_kind() from public,anon;
grant execute on function public.staff_kind() to authenticated;
do $$ declare r record; c text; begin
  for r in select * from (values('fee_payments','(select public.staff_kind())=''assistant'''),('daily_attendance','(select public.staff_kind())=''assistant'''),('exam_marks','(select public.staff_kind()) is not null')) v(t,q) loop
    execute format('drop policy if exists staff_sel on public.%I',r.t); execute format('drop policy if exists staff_ins on public.%I',r.t); execute format('drop policy if exists staff_upd on public.%I',r.t);
    execute format('create policy staff_sel on public.%I for select to authenticated using (%s)',r.t,r.q);
    execute format('create policy staff_ins on public.%I for insert to authenticated with check (%s)',r.t,r.q);
    execute format('create policy staff_upd on public.%I for update to authenticated using (%s) with check (%s)',r.t,r.q,r.q);
  end loop; end $$;
create or replace function public.log_staff() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is not null and exists(select 1 from public.staff where user_id=auth.uid()) and (tg_op='INSERT' or to_jsonb(old) is distinct from to_jsonb(new)) then
    insert into public.staff_log(staff_id,tbl,student_id,was,now_is) values(auth.uid(),tg_table_name,new.student_id,case when tg_op='UPDATE' then to_jsonb(old)-'student_id'-'id'-'created_at' end,to_jsonb(new)-'student_id'-'id'-'created_at');
  end if; return null;
end $$;
revoke all on function public.log_staff() from public,anon,authenticated;
drop trigger if exists staff_log_fee on public.fee_payments; create trigger staff_log_fee after insert or update on public.fee_payments for each row execute function public.log_staff();
drop trigger if exists staff_log_att on public.daily_attendance; create trigger staff_log_att after insert or update on public.daily_attendance for each row execute function public.log_staff();
drop trigger if exists staff_log_mark on public.exam_marks; create trigger staff_log_mark after insert or update on public.exam_marks for each row execute function public.log_staff();
create or replace function public.my_staff() returns jsonb language sql stable security definer set search_path=public as $$
  select case when public.staff_kind() is null then null else jsonb_build_object('kind',public.staff_kind(),'years',(select coalesce(jsonb_agg(distinct session_year),'[]') from public.batches where session_year is not null)) end $$;
-- the evaluator gets names and marks only: no mobile numbers, fees or attendance
create or replace function public.staff_year(p_year int) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare k text:=public.staff_kind(); a boolean;
begin
  if k is null then raise exception 'Staff only' using errcode='42501'; end if; a:=k='assistant';
  return jsonb_build_object(
   'students',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'code',coalesce(p.student_code,''),'app_id',p.app_id,'name',p.full_name,'mobile',case when a then coalesce(p.mobile,'') else '' end,'status',p.status,'time',coalesce(p.class_time,''),'photo','',
      'batches',(select coalesce(jsonb_agg(m.batch_id),'[]') from public.batch_members m where m.student_id=p.id))),'[]') from public.profiles p where p.role='student' and p.session_year=p_year and p.status<>'blocked'),
   'batches',(select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'session_year',b.session_year,'is_active',b.is_active) order by b.id),'[]') from public.batches b where b.session_year=p_year),
   'fees',case when a then (select coalesce(jsonb_agg(jsonb_build_object('student_id',f.student_id,'fee_month',f.fee_month,'fee_year',f.fee_year,'status',f.status,'amount_bdt',f.amount_bdt)),'[]') from public.fee_payments f join public.profiles p on p.id=f.student_id and p.session_year=p_year) else '[]'::jsonb end,
   'att',case when a then (select coalesce(jsonb_agg(jsonb_build_object('student_id',d.student_id,'att_date',d.att_date,'status',d.status)),'[]') from public.daily_attendance d join public.profiles p on p.id=d.student_id and p.session_year=p_year) else '[]'::jsonb end,
   'exams',(select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'session_year',e.session_year,'app_id',e.app_id,'name',e.name,'max_marks',e.max_marks,'exam_date',e.exam_date,'chapter',e.chapter,'mcq_max',e.mcq_max,'cq_max',e.cq_max)),'[]') from public.exams e where e.session_year=p_year),
   'marks',(select coalesce(jsonb_agg(jsonb_build_object('student_id',m.student_id,'exam_id',m.exam_id,'marks',m.marks,'present',m.present,'mcq',m.mcq,'cq',m.cq)),'[]') from public.exam_marks m join public.exams e on e.id=m.exam_id and e.session_year=p_year));
end $$;
create or replace function public.set_staff(p_mobile text,p_kind text) returns text language plpgsql security definer set search_path=public as $$
declare u uuid;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  if p_kind not in ('assistant','evaluator','off') then return 'kind'; end if;
  select id into u from public.profiles where mobile=p_mobile and student_type='online' and role='student' limit 1;
  if u is null then return 'not_found'; end if;
  if p_kind='off' then update public.staff set is_active=false where user_id=u; return 'ok'; end if;
  insert into public.staff(user_id,kind) values(u,p_kind) on conflict(user_id) do update set kind=excluded.kind,is_active=true;
  return 'ok';
end $$;
revoke all on function public.my_staff(),public.staff_year(int),public.set_staff(text,text) from public,anon;
grant execute on function public.my_staff(),public.staff_year(int),public.set_staff(text,text) to authenticated;

-- interest form (open to visitors)
create or replace function public.lead_options() returns table(title text,seats int,seats_left int,trial boolean) language sql stable security definer set search_path=public as $$
  select o->>0,(o->>1)::int,case when (o->>1)::int>0 then greatest(0,(o->>1)::int-(select count(*)::int from public.leads l where l.offer=o->>0 and l.status='joined')) end,coalesce((s.value->>'trial')::boolean,false)
  from public.app_settings s cross join lateral jsonb_array_elements(s.value->'offers') o where s.key='leads' and (s.value->>'on')::boolean $$;
create or replace function public.submit_lead(p_offer text,p_name text,p_mobile text,p_guardian text,p_college text,p_note text,p_ref text,p_trial boolean) returns text language plpgsql security definer set search_path=public as $$
declare o record; st text:='new';
begin
  select * into o from public.lead_options() where title=p_offer;
  if not found then return 'off'; end if;
  if char_length(btrim(coalesce(p_name,''))) not between 2 and 80 then return 'name'; end if;
  if coalesce(p_mobile,'') !~ '^01[3-9][0-9]{8}$' then return 'mobile'; end if;
  if coalesce(p_guardian,'')<>'' and p_guardian !~ '^01[3-9][0-9]{8}$' then return 'guardian'; end if;
  if exists(select 1 from public.leads where mobile=p_mobile and offer=p_offer) then return 'dup'; end if;
  if (select count(*) from public.leads where created_at>now()-interval '1 day')>=300 or (select count(*) from public.leads where created_at>now()-interval '1 minute')>=15 then return 'busy'; end if;
  if o.seats_left=0 then st:='waiting'; end if;
  insert into public.leads(offer,name,mobile,guardian_mobile,college,note,ref,trial,status)
  values(p_offer,btrim(p_name),p_mobile,nullif(p_guardian,''),nullif(left(btrim(coalesce(p_college,'')),100),''),nullif(left(btrim(coalesce(p_note,'')),500),''),nullif(left(btrim(coalesce(p_ref,'')),80),''),coalesce(p_trial,false) and o.trial,st);
  return case when st='waiting' then 'waiting' else 'ok' end;
exception when unique_violation then return 'dup';
end $$;
revoke all on function public.lead_options(),public.submit_lead(text,text,text,text,text,text,text,boolean) from public;
grant execute on function public.lead_options(),public.submit_lead(text,text,text,text,text,text,text,boolean) to anon,authenticated;

-- stories: written by the student, shown only with consent and after the teacher approves; the student can remove it any time
create or replace function public.submit_story(p_name text,p_college text,p_body text,p_consent boolean,p_guardian boolean) returns text language plpgsql security definer set search_path=public as $$
declare me public.profiles; n text;
begin
  select * into me from public.profiles where id=auth.uid() and role='student' and status='active';
  if not found then return 'not_allowed'; end if;
  if not public.student_on('stories') then return 'off'; end if;
  if not coalesce(p_consent,false) or not coalesce(p_guardian,false) then return 'consent'; end if;
  if char_length(btrim(coalesce(p_body,''))) not between 20 and 800 then return 'length'; end if;
  n:=case p_name when 'full' then me.full_name when 'first' then split_part(btrim(me.full_name),' ',1) else 'একজন শিক্ষার্থী' end;
  insert into public.stories(student_id,shown_name,college,body,guardian_ok) values(me.id,n,nullif(left(btrim(coalesce(p_college,'')),100),''),btrim(p_body),true)
  on conflict(student_id) do update set shown_name=excluded.shown_name,college=excluded.college,body=excluded.body,guardian_ok=true,consent_at=now(),status='new';
  return 'ok';
end $$;
create or replace function public.my_story() returns table(shown_name text,college text,body text,status text) language sql stable security definer set search_path=public as $$ select shown_name,college,body,status from public.stories where student_id=auth.uid() $$;
create or replace function public.withdraw_story() returns void language sql security definer set search_path=public as $$ delete from public.stories where student_id=auth.uid() $$;
create or replace function public.public_stories() returns table(shown_name text,college text,body text) language sql stable security definer set search_path=public as $$
  select shown_name,college,body from public.stories where status='published' and public.student_on('stories') order by consent_at desc limit 12 $$;
revoke all on function public.submit_story(text,text,text,boolean,boolean),public.my_story(),public.withdraw_story(),public.public_stories() from public,anon;
grant execute on function public.submit_story(text,text,text,boolean,boolean),public.my_story(),public.withdraw_story() to authenticated;
grant execute on function public.public_stories() to anon,authenticated;
commit;
