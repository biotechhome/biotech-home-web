-- 0019: question box, anonymous feedback, missed-class backup, home page content, guardian at online sign-up, teacher's own lists.
-- Adds new tables/functions only; existing data is not changed. Everything starts switched OFF.
begin;
insert into public.app_settings(key,value) values
 ('student','{"progress":false,"ask":false,"feedback":false,"catchup":false}'),
 ('home','{"on": false, "line": "শুধু ক্লাস নয়, প্রতি সপ্তাহে তোমার খাতা দেখি, ভুল ধরিয়ে দিই, অভিভাবককে জানাই।", "batches": [["HSC ICT ব্যাচ", "৩ জানুয়ারি ২০২৭ থেকে, বিকাল ৫টা", "রবি সিরিজ, প্রায় ৫ মাসের কোর্স। Python, ডেটাবেজ, সংখ্যা পদ্ধতি, ডিজিটাল ডিভাইস ও নেটওয়ার্কিং।"], ["জীববিজ্ঞান বুস্টার কোর্স", "১ ফেব্রুয়ারি ২০২৭ থেকে, প্রতিদিন বিকাল ৪টা", "HSC 2027 ব্যাচের জন্য অফলাইন শর্ট কোর্স: উদ্ভিদবিজ্ঞান ৪টি ও প্রাণিবিজ্ঞান ৪টি অধ্যায়।"]], "benefits": [["প্রতি সপ্তাহে পরীক্ষা", "২৫টি MCQ ও ১টি CQ, পরদিন ফল ও ভুল সংশোধন"], ["খাতা দেখে ফেরত", "CQ খাতা ৭ দিনের মধ্যে, কোথায় নম্বর কাটা গেল তা লেখা থাকে"], ["অভিভাবকের কাছে রিপোর্ট", "প্রতি মাসে উপস্থিতি, নম্বর ও দুর্বল অধ্যায়"], ["নাম ছাড়াই প্রশ্ন", "ক্লাসে বলতে সংকোচ হলে ওয়েবসাইটে লেখো"], ["ক্লাস মিস হলে ব্যাকআপ", "সেই দিনের পড়া ওয়েবসাইটে দেখে নাও"], ["নিজের উন্নতির গ্রাফ", "কোন অধ্যায়ে দুর্বল, নিজেই দেখতে পাবে"]], "week": [["শনি", "নতুন পড়া"], ["রবি", "নতুন পড়া"], ["সোম", "অনুশীলন ও CQ লেখা"], ["মঙ্গল", "নতুন পড়া"], ["বুধ", "প্রশ্ন করো ক্লাস"], ["বৃহস্পতি", "পরীক্ষা: ২৫ MCQ + ১ CQ"], ["শুক্র", "ফল ও ভুল সংশোধন"]]}') on conflict (key) do nothing;
create or replace function public.student_on(p text) returns boolean language sql stable security definer set search_path=public as
$$ select coalesce((select (value->>p)::boolean from public.app_settings where key='student'),false) $$;
revoke all on function public.student_on(text) from public,anon,authenticated;
grant execute on function public.student_on(text) to service_role;

-- questions: no student id is stored anywhere next to the question
create table if not exists public.questions(
  id uuid primary key default gen_random_uuid(), session_year int, batch_id uuid references public.batches(id) on delete set null,
  chapter text check (char_length(chapter)<=120), body text not null check (char_length(btrim(body)) between 5 and 1000),
  asked_on date not null default current_date, answer text check (char_length(answer)<=3000), answered_on date,
  status text not null default 'new' check (status in ('new','answered','hidden')));
create table if not exists public.feedback(
  id uuid primary key default gen_random_uuid(), session_year int, month text not null, rating int not null check (rating between 1 and 5),
  good text check (char_length(good)<=1000), better text check (char_length(better)<=1000));
-- only a daily/monthly counter per student, never linked to a text and readable by nobody through the API
create table if not exists public.box_usage(
  student_id uuid not null references public.profiles(id) on delete cascade, what text not null, slot text not null, n int not null default 1, primary key(student_id,what,slot));
create table if not exists public.class_backups(
  id uuid primary key default gen_random_uuid(), session_year int not null, batch_id uuid references public.batches(id) on delete cascade, class_time text,
  class_date date not null, item_id uuid not null references public.course_items(id) on delete cascade, note text check (char_length(note)<=300),
  days int not null default 14 check (days between 1 and 120), only_absent boolean not null default true, created_at timestamptz not null default now());
create index if not exists class_backups_item_idx on public.class_backups(item_id);
create table if not exists public.admin_state(key text primary key check (key ~ '^[a-z_]{2,40}$'), value jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
do $$ declare t text; begin
  foreach t in array array['questions','feedback','box_usage','class_backups','admin_state'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant all on public.%I to service_role',t);
    if t<>'box_usage' then
      execute format('grant select,insert,update,delete on public.%I to authenticated',t);
      execute format('drop policy if exists admin_all on public.%I',t);
      execute format('create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())',t);
    end if;
  end loop; end $$;

create or replace function public.ask_question(p_chapter text,p_body text) returns text language plpgsql security definer set search_path=public as $$
declare me public.profiles; k int; b uuid;
begin
  select * into me from public.profiles where id=auth.uid() and role='student' and status='active';
  if not found then return 'not_allowed'; end if;
  if not public.student_on('ask') then return 'off'; end if;
  if char_length(btrim(coalesce(p_body,''))) not between 5 and 1000 or char_length(coalesce(p_chapter,''))>120 then return 'length'; end if;
  insert into public.box_usage values(me.id,'ask',current_date::text,1) on conflict(student_id,what,slot) do update set n=box_usage.n+1 returning n into k;
  if k>5 then return 'too_many'; end if;
  select batch_id into b from public.batch_members where student_id=me.id order by batch_id limit 1;
  insert into public.questions(session_year,batch_id,chapter,body) values(me.session_year,b,nullif(btrim(p_chapter),''),btrim(p_body));
  return 'ok';
end $$;
create or replace function public.send_feedback(p_rating int,p_good text,p_better text) returns text language plpgsql security definer set search_path=public as $$
declare me public.profiles; m text:=to_char(now() at time zone 'Asia/Dhaka','YYYY-MM');
begin
  select * into me from public.profiles where id=auth.uid() and role='student' and status='active';
  if not found then return 'not_allowed'; end if;
  if not public.student_on('feedback') then return 'off'; end if;
  if p_rating is null or p_rating not between 1 and 5 or char_length(coalesce(p_good,''))>1000 or char_length(coalesce(p_better,''))>1000 then return 'length'; end if;
  begin insert into public.box_usage values(me.id,'feedback',m,1); exception when unique_violation then return 'done'; end;
  insert into public.feedback(session_year,month,rating,good,better) values(me.session_year,m,p_rating,nullif(btrim(p_good),''),nullif(btrim(p_better),''));
  return 'ok';
end $$;
create or replace function public.answered_questions() returns table(id uuid,chapter text,body text,answer text,answered_on date) language sql stable security definer set search_path=public as $$
  select q.id,q.chapter,q.body,q.answer,q.answered_on from public.questions q join public.profiles p on p.id=auth.uid() and p.status='active'
  where q.status='answered' and q.session_year is not distinct from p.session_year and public.student_on('ask') order by q.answered_on desc,q.id limit 200 $$;

-- missed class: which backups are open for a student
create or replace function public.backup_open(p_student uuid,b public.class_backups) returns boolean language sql stable security definer set search_path=public as $$
  select public.student_on('catchup') and (now() at time zone 'Asia/Dhaka')::date between b.class_date and b.class_date+b.days
   and exists(select 1 from public.profiles p where p.id=p_student and p.status='active' and p.session_year=b.session_year
     and (b.class_time is null or p.class_time=b.class_time)
     and (b.batch_id is null or exists(select 1 from public.batch_members m where m.batch_id=b.batch_id and m.student_id=p.id))
     and (not b.only_absent or exists(select 1 from public.daily_attendance a where a.student_id=p.id and a.att_date=b.class_date and a.status='absent'))) $$;
create or replace function public.student_can_open(p_student uuid,p_item uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.course_items i where i.id=p_item and public.student_has_course(p_student,i.course_id))
      or exists(select 1 from public.class_backups b where b.item_id=p_item and public.backup_open(p_student,b)) $$;
create or replace function public.my_backups() returns table(item_id uuid,course_id uuid,title text,class_date date,note text,open_until date) language sql stable security definer set search_path=public as $$
  select distinct on (b.class_date,b.item_id) i.id,i.course_id,i.title,b.class_date,b.note,b.class_date+b.days from public.class_backups b join public.course_items i on i.id=b.item_id and i.is_active
  where auth.uid() is not null and public.backup_open(auth.uid(),b) order by b.class_date desc,b.item_id $$;

revoke all on function public.ask_question(text,text),public.send_feedback(int,text,text),public.answered_questions(),public.my_backups() from public,anon;
grant execute on function public.ask_question(text,text),public.send_feedback(int,text,text),public.answered_questions(),public.my_backups() to authenticated;
revoke all on function public.backup_open(uuid,public.class_backups),public.student_can_open(uuid,uuid) from public,anon,authenticated;
grant execute on function public.backup_open(uuid,public.class_backups),public.student_can_open(uuid,uuid) to service_role;

-- online sign-up may carry the guardian's name and number; a bad value never blocks the sign-up
create or replace function public.save_signup_guardian() returns trigger language plpgsql security definer set search_path=public as $$
declare g text:=coalesce(new.raw_user_meta_data->>'guardian_mobile',''); n text:=left(btrim(coalesce(new.raw_user_meta_data->>'guardian_name','')),80); c text:=left(btrim(coalesce(new.raw_user_meta_data->>'college','')),100);
begin
  if coalesce(new.raw_app_meta_data->>'created_by_admin','')<>'true' and exists(select 1 from public.profiles where id=new.id) and (g ~ '^01[3-9][0-9]{8}$' or n<>'' or c<>'') then
    begin insert into public.student_info(student_id,guardian_mobile,guardian_name,college,joined_on)
      values(new.id,case when g ~ '^01[3-9][0-9]{8}$' then g end,nullif(n,''),nullif(c,''),current_date) on conflict(student_id) do nothing;
    exception when others then null; end;
  end if;
  return new;
end $$;
revoke all on function public.save_signup_guardian() from public,anon,authenticated;
drop trigger if exists on_auth_user_created_guardian on auth.users;
create trigger on_auth_user_created_guardian after insert on auth.users for each row execute function public.save_signup_guardian();
commit;
