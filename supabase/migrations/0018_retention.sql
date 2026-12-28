-- 0018: student file, exam date/chapter/MCQ-CQ split, follow-ups, parent reports, CQ script returns, departures.
-- Adds new tables/columns only; existing data is not changed. All new tables are readable by the admin only.
begin;
alter table public.exams add column if not exists exam_date date;
alter table public.exams add column if not exists chapter text;
alter table public.exams add column if not exists mcq_max int;
alter table public.exams add column if not exists cq_max int;
alter table public.exams drop constraint if exists exams_split_chk;
alter table public.exams add constraint exams_split_chk check ((mcq_max is null and cq_max is null) or (coalesce(mcq_max,0)>=0 and coalesce(cq_max,0)>=0 and coalesce(mcq_max,0)+coalesce(cq_max,0)=max_marks));
alter table public.exam_marks add column if not exists mcq int check (mcq is null or mcq>=0);
alter table public.exam_marks add column if not exists cq int check (cq is null or cq>=0);

create table if not exists public.student_info(
  student_id uuid primary key references public.profiles(id) on delete cascade,
  college text, guardian_name text, guardian_mobile text check (guardian_mobile is null or guardian_mobile ~ '^01[3-9][0-9]{8}$'),
  weak_chapters text, private_note text, joined_on date, level int check (level between 1 and 3), updated_at timestamptz not null default now());
create table if not exists public.followups(
  id uuid primary key default gen_random_uuid(), student_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('abs','drop','new','again','other')), ref text, cause text check (cause in ('study','money','family','other')),
  note text, done_on date not null default current_date, next_on date, created_at timestamptz not null default now());
create index if not exists followups_student_idx on public.followups(student_id,done_on desc);
create table if not exists public.parent_reports(
  student_id uuid not null references public.profiles(id) on delete cascade, month text not null check (month ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
  task text, sent_at timestamptz not null default now(), primary key(student_id,month));
create table if not exists public.cq_returns(
  id uuid primary key default gen_random_uuid(), session_year int not null, exam_id uuid references public.exams(id) on delete set null,
  batch_id uuid references public.batches(id) on delete set null, title text not null, papers int check (papers between 1 and 5000), evaluator text,
  taken_on date not null, returned_on date, created_at timestamptz not null default now(), check (returned_on is null or returned_on>=taken_on));
create table if not exists public.departures(
  id uuid primary key default gen_random_uuid(), student_id uuid not null references public.profiles(id) on delete cascade,
  left_on date not null default current_date, reason text not null check (reason in ('study','money','family','other_coaching','moved','exam_done','unknown')),
  note text, months int check (months is null or months>=0), came_back_on date, created_at timestamptz not null default now());
create index if not exists departures_student_idx on public.departures(student_id);
do $$ declare t text; begin
  foreach t in array array['student_info','followups','parent_reports','cq_returns','departures'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select,insert,update,delete on public.%I to authenticated',t);
    execute format('grant all on public.%I to service_role',t);
    execute format('drop policy if exists admin_all on public.%I',t);
    execute format('create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())',t);
  end loop; end $$;
insert into public.app_settings(key,value) values
 ('care','{"follow":false,"report":false,"cq":false,"level":false,"leave":false}'),('merit_ten','{"on":false}') on conflict (key) do nothing;

-- merit list: with the merit_ten switch on, students also see only the first 10 ranks (the teacher still sees all)
create or replace function public.merit_list(p_session integer, p_exam uuid default null)
returns table (rank bigint, full_name text, marks integer, max_marks integer, percent numeric)
language sql stable security definer set search_path = public as
$$
  with src as (
    select p.id, p.full_name, m.marks, e.max_marks
    from public.exam_marks m
    join public.exams e on e.id = m.exam_id and e.public_merit and e.session_year = p_session
    join public.profiles p on p.id = m.student_id and p.status = 'active' and p.session_year = p_session
    where m.present and (p_exam is null or e.id = p_exam)
  ), agg as (
    select id, full_name, sum(marks)::integer as marks, sum(max_marks)::integer as max_marks from src group by id, full_name
  ), ranked as (
    select rank() over (order by (marks::numeric / nullif(max_marks, 0)) desc nulls last) as rank, full_name, marks, max_marks,
           round(marks * 100.0 / nullif(max_marks, 0), 1) as percent
    from agg
  )
  select rank, full_name, marks, max_marks, percent from ranked
  where rank <= 10 or public.is_admin() or (auth.uid() is not null and not public.setting_on('merit_ten'))
  order by rank, full_name limit 200
$$;
commit;
