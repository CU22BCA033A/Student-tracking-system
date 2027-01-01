-- The kind of help that suits each student now (subject_code 'ALL' = overall), and learning material added by staff.
create table student_paths (
  college_id uuid not null,
  student_id uuid not null,
  subject_code text not null, -- a subject, or ALL
  path text not null check (path in ('start','pass','build','top')),
  reason text not null,
  now numeric, need numeric, max numeric,
  previous text check (previous in ('start','pass','build','top')),
  since date not null default current_date,
  primary key (student_id, subject_code),
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade
);
create index on student_paths (college_id, subject_code, path);
create table study_materials (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references colleges on delete cascade,
  chapter_id text not null references chapters,
  topic_id text references topics,
  subject_code text not null references subjects,
  level text not null check (level in ('basics','practice','challenge')),
  title text not null,
  body text,
  url text check (url ~ '^https?://'),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  check (body is not null or url is not null),
  foreign key (college_id, created_by) references users (college_id, id)
);
create index on study_materials (college_id, chapter_id);
alter table student_paths enable row level security;
alter table study_materials enable row level security;
grant select on student_paths to app_user;
-- a lecturer sees the path in the subjects they teach; the overall path uses every subject
create policy read on student_paths for select to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or student_id in (select app.full_students()) or (student_id, subject_code) in (select t.student_id, t.subject_code from app.taught() t)));
create function app.may_add_material(subject text) returns boolean language sql stable security definer set search_path = public
  as $$ select app.wide() or (app.has_role('lecturer') and exists (select from teaching_assignments t where t.user_id = app.uid() and t.college_id = app.college_id() and t.subject_code = subject)) $$;
grant execute on function app.may_add_material(text) to app_user;
grant select, insert, delete on study_materials to app_user;
create policy read on study_materials for select to app_user using (college_id = (select app.college_id()));
create policy add on study_materials for insert to app_user with check (college_id = (select app.college_id()) and created_by = (select app.uid()) and app.may_add_material(subject_code));
create policy remove on study_materials for delete to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or created_by = (select app.uid())));
