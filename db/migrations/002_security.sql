-- Row-level security. The server switches to app_user for every request and sets
-- app.user_id; everything else (college, roles, visibility) is looked up here.
do $$ begin
  if not exists (select from pg_roles where rolname = 'app_user') then create role app_user nologin; end if;
end $$;
do $$ begin execute format('grant app_user to %I', current_user); end $$;

create schema app;
grant usage on schema app, public to app_user;

create function app.uid() returns uuid language sql stable
  as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;
-- null when the account is inactive or the college is not approved, which closes every policy below
create function app.college_id() returns uuid language sql stable security definer set search_path = public
  as $$ select u.college_id from users u join colleges c on c.id = u.college_id
        where u.id = app.uid() and u.active and c.status = 'approved' $$;
create function app.has_role(variadic r text[]) returns boolean language sql stable security definer set search_path = public
  as $$ select coalesce((select roles && r from users where id = app.uid() and active), false) $$;
create function app.is_owner() returns boolean language sql stable security definer set search_path = public
  as $$ select app.has_role('owner') $$;
create function app.wide() returns boolean language sql stable
  as $$ select app.has_role('admin','principal') $$;
create function app.staff() returns boolean language sql stable
  as $$ select app.has_role('admin','principal','lecturer','mentor') $$;

-- (student, subject) pairs the lecturer teaches
create function app.taught() returns table (student_id uuid, subject_code text) language sql stable security definer set search_path = public
  as $$ select s.id, t.subject_code from teaching_assignments t join students s on s.section_id = t.section_id
        where t.user_id = app.uid() and t.college_id = app.college_id() and app.has_role('lecturer') $$;
-- students whose every subject is visible: own record, own child, mentored
create function app.full_students() returns setof uuid language sql stable security definer set search_path = public
  as $$ select id from students where user_id = app.uid() and college_id = app.college_id()
        union select student_id from guardians where user_id = app.uid() and college_id = app.college_id()
        union select student_id from mentor_assignments where user_id = app.uid() and college_id = app.college_id() and app.has_role('mentor') $$;
create function app.mentored() returns setof uuid language sql stable security definer set search_path = public
  as $$ select student_id from mentor_assignments where user_id = app.uid() and college_id = app.college_id() and app.has_role('mentor') $$;
create function app.seen_students() returns setof uuid language sql stable security definer set search_path = public
  as $$ select app.full_students() union select student_id from app.taught() $$;
create function app.staff_students() returns setof uuid language sql stable security definer set search_path = public
  as $$ select app.mentored() union select student_id from app.taught() $$;
create function app.own_student() returns uuid language sql stable security definer set search_path = public
  as $$ select id from students where user_id = app.uid() and college_id = app.college_id() $$;
create function app.seen_sections() returns setof uuid language sql stable security definer set search_path = public
  as $$ select section_id from students where id in (select app.seen_students())
        union select section_id from teaching_assignments where user_id = app.uid() and college_id = app.college_id() $$;
create function app.seen_users() returns setof uuid language sql stable security definer set search_path = public
  as $$ select app.uid()
        union select id from users where college_id = app.college_id() and app.staff() and roles && array['admin','principal','lecturer','mentor']
        union select s.user_id from students s where s.id in (select app.staff_students())
        union select g.user_id from guardians g where g.student_id in (select app.mentored()) $$;
create function app.family_tests() returns setof uuid language sql stable security definer set search_path = public
  as $$ select ts.test_id from test_sections ts join tests t on t.id = ts.test_id
        where ts.section_id in (select section_id from students where id in (select app.full_students())) and not t.is_template $$;
create function app.released_tests() returns setof uuid language sql stable security definer set search_path = public
  as $$ select id from tests where released and id in (select app.family_tests()) $$;

-- Platform owner: accounts and counts only, never marks
create function app.owner_colleges() returns table (id uuid, slug text, name text, short_name text, code text, town text, district text,
    email text, phone text, status text, decision_note text, created_at timestamptz, email_verified boolean, contact text,
    students bigint, staff bigint, tests bigint, last_activity timestamptz)
  language sql stable security definer set search_path = public as $$
  select c.id, c.slug, c.name, c.short_name, c.code, c.town, c.district, c.email, c.phone, c.status, c.decision_note, c.created_at,
    exists (select from users u where u.college_id = c.id and u.email_verified),
    (select u.name from users u where u.college_id = c.id order by u.created_at limit 1),
    (select count(*) from students s where s.college_id = c.id),
    (select count(*) from users u where u.college_id = c.id and u.roles && array['admin','principal','lecturer','mentor']),
    (select count(*) from tests t where t.college_id = c.id and not t.is_template),
    (select max(at) from audit_log a where a.college_id = c.id)
  from colleges c where app.is_owner() order by (c.status = 'pending') desc, c.created_at desc $$;
create function app.decide_college(target uuid, new_status text, note text) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if not app.is_owner() then raise exception 'Only the platform owner can do this'; end if;
  update colleges set status = new_status, decision_note = note, decided_at = now() where id = target;
  if new_status <> 'approved' then
    delete from sessions s using users u where u.id = s.user_id and u.college_id = target;
  end if;
end $$;

revoke all on all functions in schema app from public;
grant execute on all functions in schema app to app_user;

-- Every table: security on, nothing granted by default
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public', t);
  end loop;
end $$;

-- Shared reference data
do $$ declare t text; begin
  foreach t in array array['exams','exam_patterns','subjects','chapters','topics','chapter_prerequisites'] loop
    execute format('grant select on %I to app_user', t);
    execute format('create policy read_all on %I for select to app_user using (true)', t);
  end loop;
end $$;

-- colleges: own row only. Status can change only through app.decide_college.
grant select on colleges to app_user;
grant update (name, name_kn, short_name, code, town, district, email, phone, accent, settings, logo_version) on colleges to app_user;
create policy own on colleges for select to app_user using (id = (select app.college_id()));
create policy edit on colleges for update to app_user using (id = (select app.college_id()) and (select app.has_role('admin')));
grant select, insert, update, delete on college_logos to app_user;
create policy own on college_logos for all to app_user using (college_id = (select app.college_id()) and (select app.has_role('admin')));

-- users: the password hash can be written but never read through app_user
grant select (id, college_id, login, email, email_verified, phone, name, must_change_password, roles, lang, active, created_at) on users to app_user;
grant insert on users to app_user;
grant update (login, email, phone, name, password_hash, must_change_password, roles, active) on users to app_user;
create policy seen on users for select to app_user using (id = (select app.uid()) or (college_id = (select app.college_id()) and ((select app.wide()) or id in (select app.seen_users()))));
create policy admin_add on users for insert to app_user with check (college_id = (select app.college_id()) and (select app.has_role('admin')));
create policy admin_edit on users for update to app_user using (college_id = (select app.college_id()) and (select app.has_role('admin')));

-- Setup tables: whole college staff read, admin writes
do $$ declare t text; begin
  foreach t in array array['academic_years','sections','calendar_events','chapter_weightages'] loop
    execute format('grant select, insert, update, delete on %I to app_user', t);
    execute format('create policy admin on %I for all to app_user using (college_id = (select app.college_id()) and (select app.has_role(''admin'')))', t);
  end loop;
end $$;
create policy read on academic_years for select to app_user using (college_id = (select app.college_id()));
create policy read on calendar_events for select to app_user using (college_id = (select app.college_id()));
create policy read on chapter_weightages for select to app_user using (college_id = (select app.college_id()));
create policy read on sections for select to app_user using (college_id = (select app.college_id()) and ((select app.staff()) or id in (select app.seen_sections())));

grant select, insert, update, delete on score_rank_reference to app_user;
create policy read on score_rank_reference for select to app_user using (college_id is null or college_id = (select app.college_id()));
create policy admin on score_rank_reference for all to app_user using (college_id = (select app.college_id()) and (select app.has_role('admin')));

-- People
grant select, insert, update, delete on students, student_targets, teaching_assignments, mentor_assignments, guardians, consents to app_user;
create policy read on students for select to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or id in (select app.seen_students())));
create policy admin on students for all to app_user using (college_id = (select app.college_id()) and (select app.has_role('admin')));
create policy read on student_targets for select to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or student_id in (select app.seen_students())));
create policy edit on student_targets for all to app_user using (college_id = (select app.college_id()) and ((select app.has_role('admin')) or student_id in (select app.mentored())));
create policy read on teaching_assignments for select to app_user using (college_id = (select app.college_id()) and (select app.staff()));
create policy admin on teaching_assignments for all to app_user using (college_id = (select app.college_id()) and (select app.has_role('admin')));
create policy read on mentor_assignments for select to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or user_id = (select app.uid())));
create policy admin on mentor_assignments for all to app_user using (college_id = (select app.college_id()) and (select app.has_role('admin')));
create policy read on guardians for select to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or user_id = (select app.uid()) or student_id in (select app.mentored())));
create policy admin on guardians for all to app_user using (college_id = (select app.college_id()) and (select app.has_role('admin')));
create policy read on consents for select to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or student_id in (select app.full_students())));
create policy admin on consents for all to app_user using (college_id = (select app.college_id()) and (select app.has_role('admin')));

-- Tests: staff see every test in the college; families see tests set for their section
grant select, insert, update, delete on tests, test_sections, questions, test_parts to app_user;
create policy read on tests for select to app_user using (college_id = (select app.college_id()) and ((select app.staff()) or id in (select app.family_tests())));
create policy read on test_sections for select to app_user using (college_id = (select app.college_id()) and ((select app.staff()) or section_id in (select app.seen_sections())));
create policy read on test_parts for select to app_user using (college_id = (select app.college_id()) and ((select app.staff()) or test_id in (select app.released_tests())));
-- answer keys stay hidden from students until the test is released
create policy read on questions for select to app_user using (college_id = (select app.college_id()) and ((select app.staff()) or test_id in (select app.released_tests())));
-- a lecturer can change tests they made or that include a section they teach
create function app.editable_tests() returns setof uuid language sql stable security definer set search_path = public
  as $$ select t.id from tests t where t.college_id = app.college_id() and (app.has_role('admin') or (app.has_role('lecturer') and (t.created_by = app.uid()
        or exists (select from test_sections ts join teaching_assignments ta on ta.section_id = ts.section_id where ts.test_id = t.id and ta.user_id = app.uid())))) $$;
grant execute on function app.editable_tests() to app_user;
create policy add on tests for insert to app_user with check (college_id = (select app.college_id()) and (select app.has_role('admin','lecturer')) and created_by = (select app.uid()));
create policy edit on tests for update to app_user using (id in (select app.editable_tests())) with check (college_id = (select app.college_id()));
create policy remove on tests for delete to app_user using (college_id = (select app.college_id()) and ((select app.has_role('admin')) or created_by = (select app.uid())));
do $$ declare t text; begin
  foreach t in array array['test_sections','questions','test_parts'] loop
    execute format('create policy edit on %I for all to app_user using (college_id = (select app.college_id()) and test_id in (select app.editable_tests()))', t);
  end loop;
end $$;

-- Marks: own subject in own sections, mentored students, own record or own child, or whole college
grant select, insert, update, delete on test_entries, part_marks, responses, error_reasons to app_user;
create policy read on test_entries for select to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or student_id in (select app.staff_students()) or test_id in (select app.released_tests()) and student_id in (select app.full_students())));
create policy edit on test_entries for all to app_user using (college_id = (select app.college_id()) and ((select app.has_role('admin')) or student_id in (select t.student_id from app.taught() t)));
do $$ declare t text; begin
  foreach t in array array['part_marks','responses','error_reasons'] loop
    execute format('create policy edit on %I for all to app_user using (college_id = (select app.college_id()) and ((select app.has_role(''admin'')) or (student_id, subject_code) in (select t.student_id, t.subject_code from app.taught() t)))', t);
  end loop;
end $$;
create policy read on part_marks for select to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or student_id in (select app.mentored()) or (student_id in (select app.full_students()) and exists (select from test_parts p where p.id = part_id))));
create policy read on responses for select to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or student_id in (select app.mentored()) or (student_id in (select app.full_students()) and test_id in (select app.released_tests()))));
create policy read on error_reasons for select to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or student_id in (select app.full_students())));
create policy self_tag on error_reasons for all to app_user using (college_id = (select app.college_id()) and student_id = (select app.own_student())) with check (college_id = (select app.college_id()) and student_id = (select app.own_student()) and tagged_by = (select app.uid()));

-- Calculated tables: read-only here
grant select on results, cohort_stats, mastery, predictions, support_flags to app_user;
grant update (cause_override) on mastery to app_user;
create policy read on results for select to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or student_id in (select app.mentored())
  or (student_id, subject_code) in (select t.student_id, t.subject_code from app.taught() t)
  or (student_id in (select app.full_students()) and test_id in (select app.released_tests()))));
-- families see an average only when it covers 10 or more students
create policy read on cohort_stats for select to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or (section_id in (select app.seen_sections()) and ((select app.staff()) or (n >= 10 and test_id in (select app.released_tests()))))));
create policy read on mastery for select to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or student_id in (select app.full_students()) or (student_id, subject_code) in (select t.student_id, t.subject_code from app.taught() t)));
create policy override on mastery for update to app_user using (college_id = (select app.college_id()) and ((select app.has_role('admin')) or student_id in (select app.mentored()) or (student_id, subject_code) in (select t.student_id, t.subject_code from app.taught() t)));
create policy read on predictions for select to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or student_id in (select app.full_students())));
-- flags are private to staff
create policy read on support_flags for select to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or student_id in (select app.staff_students())));

grant select, insert, update, delete on actual_results to app_user;
create policy read on actual_results for select to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or student_id in (select app.full_students())));
create policy admin on actual_results for all to app_user using (college_id = (select app.college_id()) and (select app.has_role('admin')));

-- Closing the loop
grant select, insert, update, delete on interventions, intervention_students, study_plan_items, mistake_reviews, mentor_notes, parent_messages, dashboards to app_user;
create policy staff on interventions for select to app_user using (college_id = (select app.college_id()) and (select app.staff()));
create policy add on interventions for insert to app_user with check (college_id = (select app.college_id()) and (select app.staff()) and created_by = (select app.uid()));
create policy edit on interventions for update to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or created_by = (select app.uid()) or owner_id = (select app.uid())));
create policy staff on intervention_students for all to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or student_id in (select app.staff_students())));
create policy read on study_plan_items for select to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or student_id in (select app.full_students())));
create policy edit on study_plan_items for all to app_user using (college_id = (select app.college_id()) and ((select app.has_role('admin')) or student_id in (select app.mentored()) or student_id = (select app.own_student())));
create policy own on mistake_reviews for all to app_user using (college_id = (select app.college_id()) and student_id = (select app.own_student()));
create policy staff on mentor_notes for select to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or student_id in (select app.mentored()) or (shared and student_id in (select app.full_students()))));
create policy add on mentor_notes for insert to app_user with check (college_id = (select app.college_id()) and author_id = (select app.uid()) and ((select app.wide()) or student_id in (select app.mentored())));
create policy edit on mentor_notes for update to app_user using (college_id = (select app.college_id()) and author_id = (select app.uid()));
create policy remove on mentor_notes for delete to app_user using (college_id = (select app.college_id()) and author_id = (select app.uid()));
create policy staff on parent_messages for all to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or student_id in (select app.mentored())));
create policy own on dashboards for all to app_user using (college_id = (select app.college_id()) and user_id = (select app.uid()));

-- A student can see their own attempt; the server writes it so that time limits hold
grant select on online_attempts to app_user;
create policy read on online_attempts for select to app_user using (college_id = (select app.college_id()) and ((select app.wide()) or student_id = (select app.own_student()) or student_id in (select app.staff_students())));

-- Audit log: add-only
grant select, insert on audit_log to app_user;
create policy add on audit_log for insert to app_user with check (user_id = (select app.uid()) and college_id is not distinct from (select app.college_id()));
create policy read on audit_log for select to app_user using (college_id = (select app.college_id()) and (select app.has_role('admin')));

-- sessions, email_tokens and rate_limits: no grants and no policies, so app_user cannot touch them.
