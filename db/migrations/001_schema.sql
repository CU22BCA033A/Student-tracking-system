-- Abhyasa schema. Links between college-owned tables include college_id, so a row
-- in one college cannot point at a row in another even if application code is wrong.

-- ───────────── Shared reference data (read-only to colleges)
create table exams (
  code text primary key,
  name text not null,
  short_name text not null,
  subjects text[] not null,
  requires_subject text,
  result_kind text not null check (result_kind in ('marks','percentile','merit')),
  sort int not null
);
create table exam_patterns (
  id text primary key,
  exam_code text not null references exams,
  year int not null,
  name text not null,
  duration_min int not null,
  mode text not null,
  sections jsonb not null,
  rules jsonb not null default '{}',
  source_url text,
  source_note text not null,
  verified boolean not null default false,
  unique (exam_code, year)
);
create table subjects (
  code text primary key,
  name text not null,
  name_kn text not null,
  board_theory int not null,
  board_internal int not null,
  has_syllabus boolean not null default true,
  sort int not null
);
create table chapters (
  id text primary key,
  subject_code text not null references subjects,
  class_year int not null check (class_year in (1,2)),
  unit text not null,
  name text not null,
  seq int not null,
  exams text[] not null
);
create table topics (
  id text primary key,
  chapter_id text not null references chapters,
  name text not null,
  seq int not null
);
create table chapter_prerequisites (
  chapter_id text references chapters,
  requires_id text references chapters,
  primary key (chapter_id, requires_id)
);

-- ───────────── Colleges and accounts
create table colleges (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  name_kn text,
  short_name text not null,
  code text not null,
  town text not null,
  district text not null,
  email text not null,
  phone text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','suspended')),
  decision_note text,
  decided_at timestamptz,
  accent text not null default 'teal' check (accent in ('teal','indigo','maroon','forest','slate')),
  settings jsonb not null default '{}',
  logo_version int not null default 0,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create table college_logos (
  college_id uuid primary key references colleges on delete cascade,
  full_webp bytea not null,
  icon_png bytea not null,
  updated_at timestamptz not null default now()
);
create table users (
  id uuid primary key default gen_random_uuid(),
  college_id uuid references colleges on delete cascade,
  login text not null,
  email text,
  email_verified boolean not null default false,
  phone text,
  name text not null,
  password_hash text not null,
  must_change_password boolean not null default false,
  roles text[] not null check (cardinality(roles) > 0 and roles <@ array['owner','admin','principal','lecturer','mentor','student','parent']),
  lang text not null default 'en' check (lang in ('en','kn')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (college_id, id),
  check ((college_id is null) = ('owner' = any(roles)))
);
create unique index users_login on users (lower(login));
create table sessions (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index on sessions (user_id);
create table email_tokens (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  kind text not null check (kind in ('verify','reset')),
  expires_at timestamptz not null
);
create table rate_limits (
  key text primary key,
  count int not null,
  resets_at timestamptz not null
);

-- ───────────── College setup
create table academic_years (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references colleges on delete cascade,
  name text not null,
  starts_on date not null,
  ends_on date not null,
  is_current boolean not null default false,
  unique (college_id, id), unique (college_id, name), check (ends_on > starts_on)
);
create unique index one_current_year on academic_years (college_id) where is_current;
create table sections (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references colleges on delete cascade,
  year_id uuid not null,
  name text not null,
  class_year int not null check (class_year in (1,2)),
  stream text not null check (stream in ('PCMB','PCMC')),
  unique (college_id, id), unique (year_id, name),
  foreign key (college_id, year_id) references academic_years (college_id, id)
);
create table students (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references colleges on delete cascade,
  user_id uuid,
  section_id uuid not null,
  roll_no text not null,
  name text not null,
  extra_biology boolean not null default false,
  extra_time_pct int not null default 0 check (extra_time_pct between 0 and 100),
  active boolean not null default true,
  joined_on date not null default current_date,
  unique (college_id, id), unique (college_id, roll_no), unique (user_id),
  foreign key (college_id, section_id) references sections (college_id, id),
  foreign key (college_id, user_id) references users (college_id, id)
);
create index on students (section_id);
create table student_targets (
  college_id uuid not null,
  student_id uuid not null,
  exam_code text not null references exams,
  exam_year int not null,
  is_primary boolean not null default false,
  goal_score numeric,
  override_note text,
  primary key (student_id, exam_code),
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade
);
create unique index one_primary_target on student_targets (student_id) where is_primary;
create table teaching_assignments (
  college_id uuid not null,
  user_id uuid not null,
  section_id uuid not null,
  subject_code text not null references subjects,
  primary key (user_id, section_id, subject_code),
  foreign key (college_id, user_id) references users (college_id, id) on delete cascade,
  foreign key (college_id, section_id) references sections (college_id, id) on delete cascade
);
create table mentor_assignments (
  college_id uuid not null,
  user_id uuid not null,
  student_id uuid not null,
  primary key (user_id, student_id),
  foreign key (college_id, user_id) references users (college_id, id) on delete cascade,
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade
);
create table guardians (
  college_id uuid not null,
  user_id uuid not null,
  student_id uuid not null,
  primary key (user_id, student_id),
  foreign key (college_id, user_id) references users (college_id, id) on delete cascade,
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade
);
create table consents (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null,
  student_id uuid not null,
  guardian_name text not null,
  purpose text not null,
  given_on date not null,
  withdrawn_on date,
  recorded_by uuid,
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade
);
create table chapter_weightages (
  college_id uuid not null references colleges on delete cascade,
  exam_code text not null references exams,
  chapter_id text not null references chapters,
  questions numeric not null check (questions >= 0),
  source text not null,
  primary key (college_id, exam_code, chapter_id)
);
-- college_id null = shared reference; otherwise that college's own import
create table score_rank_reference (
  id uuid primary key default gen_random_uuid(),
  college_id uuid references colleges on delete cascade,
  exam_code text not null references exams,
  year int not null,
  score numeric not null,
  value numeric not null check (value > 0),
  kind text not null check (kind in ('rank','percentile')),
  source text not null,
  verified boolean not null default false,
  unique nulls not distinct (college_id, exam_code, year, kind, score)
);

-- ───────────── Tests and marks
create table tests (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references colleges on delete cascade,
  year_id uuid not null,
  name text not null,
  held_on date not null,
  exam_code text not null references exams,
  kind text not null check (kind in ('chapter','part','full')),
  level text not null check (level in ('totals','chapters','responses')),
  duration_min int not null default 60 check (duration_min between 1 and 600),
  online boolean not null default false,
  opens_at timestamptz,
  closes_at timestamptz,
  released boolean not null default false,
  is_template boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (college_id, id),
  foreign key (college_id, year_id) references academic_years (college_id, id)
);
create index on tests (college_id, held_on);
create table test_sections (
  college_id uuid not null,
  test_id uuid not null,
  section_id uuid not null,
  primary key (test_id, section_id),
  foreign key (college_id, test_id) references tests (college_id, id) on delete cascade,
  foreign key (college_id, section_id) references sections (college_id, id) on delete cascade
);
create table questions (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null,
  test_id uuid not null,
  no int not null,
  subject_code text not null references subjects,
  chapter_id text references chapters,
  topic_id text references topics,
  difficulty text check (difficulty in ('easy','medium','hard')),
  skill text check (skill in ('recall','concept','application','calculation')),
  kind text not null default 'mcq' check (kind in ('mcq','num')),
  marks numeric not null check (marks > 0),
  negative numeric not null default 0 check (negative >= 0),
  correct text[] not null default '{}',
  status text not null default 'normal' check (status in ('normal','bonus','removed')),
  body text,
  options text[],
  unique (test_id, no), unique (college_id, id),
  foreign key (college_id, test_id) references tests (college_id, id) on delete cascade
);
create table test_parts (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null,
  test_id uuid not null,
  subject_code text not null references subjects,
  chapter_id text references chapters,
  component text not null default 'theory' check (component in ('theory','internal')),
  label text not null,
  max_marks numeric not null check (max_marks > 0),
  seq int not null,
  unique (college_id, id),
  foreign key (college_id, test_id) references tests (college_id, id) on delete cascade
);
create table test_entries (
  college_id uuid not null,
  test_id uuid not null,
  student_id uuid not null,
  status text not null check (status in ('present','absent')),
  primary key (test_id, student_id),
  foreign key (college_id, test_id) references tests (college_id, id) on delete cascade,
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade
);
create index on test_entries (student_id);
create table part_marks (
  college_id uuid not null,
  part_id uuid not null,
  student_id uuid not null,
  subject_code text not null,
  marks numeric not null, -- totals can be below zero in exams with negative marking
  primary key (part_id, student_id),
  foreign key (college_id, part_id) references test_parts (college_id, id) on delete cascade,
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade
);
create index on part_marks (student_id);
-- One row per student, test and subject. answers maps question number → answer ("" = blank).
create table responses (
  college_id uuid not null,
  test_id uuid not null,
  student_id uuid not null,
  subject_code text not null references subjects,
  answers jsonb not null,
  times jsonb,
  primary key (test_id, student_id, subject_code),
  foreign key (college_id, test_id) references tests (college_id, id) on delete cascade,
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade
);
create index on responses (student_id);
create table error_reasons (
  college_id uuid not null,
  question_id uuid not null,
  student_id uuid not null,
  subject_code text not null,
  reason text not null check (reason in ('concept','careless','calculation','misread','guess','time')),
  tagged_by uuid not null,
  tagged_at timestamptz not null default now(),
  primary key (question_id, student_id),
  foreign key (college_id, question_id) references questions (college_id, id) on delete cascade,
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade
);

-- ───────────── Calculated by the engine; written only by the server
create table results (
  college_id uuid not null,
  test_id uuid not null,
  student_id uuid not null,
  subject_code text not null,
  marks numeric not null,
  max_marks numeric not null,
  correct int, wrong int, blank int,
  lost_negative numeric, lost_blank numeric, lost_wrong numeric,
  primary key (test_id, student_id, subject_code),
  foreign key (college_id, test_id) references tests (college_id, id) on delete cascade,
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade
);
create index on results (student_id);
create table cohort_stats (
  college_id uuid not null,
  test_id uuid not null,
  section_id uuid not null,
  subject_code text not null,          -- 'ALL' for the whole test
  n int not null,
  avg_pct numeric not null,
  primary key (test_id, section_id, subject_code),
  foreign key (college_id, test_id) references tests (college_id, id) on delete cascade,
  foreign key (college_id, section_id) references sections (college_id, id) on delete cascade
);
create table mastery (
  college_id uuid not null,
  student_id uuid not null,
  chapter_id text not null references chapters,
  subject_code text not null,
  score numeric,
  band text not null,
  confidence text not null,
  questions int not null,
  tests int not null,
  accuracy numeric,
  attempt_rate numeric,
  cause text,
  cause_evidence text,
  cause_override text,
  updated_at timestamptz not null default now(),
  primary key (student_id, chapter_id),
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade
);
create table predictions (
  id bigint generated always as identity primary key,
  college_id uuid not null,
  student_id uuid not null,
  exam_code text not null references exams,
  made_on date not null default current_date,
  low numeric, high numeric, max_score numeric not null,
  confidence text not null check (confidence in ('none','low','medium','high')),
  detail jsonb not null,
  engine_version text not null,
  unique (student_id, exam_code, made_on),
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade
);
create table support_flags (
  college_id uuid not null,
  student_id uuid primary key,
  reasons jsonb not null,
  score numeric not null,
  updated_at timestamptz not null default now(),
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade
);
create table actual_results (
  college_id uuid not null,
  student_id uuid not null,
  exam_code text not null references exams,
  exam_year int not null,
  score numeric not null,
  predicted_low numeric, predicted_high numeric,
  recorded_by uuid,
  primary key (student_id, exam_code, exam_year),
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade
);

-- ───────────── Closing the loop
create table interventions (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references colleges on delete cascade,
  chapter_id text not null references chapters,
  subject_code text not null references subjects,
  action text not null check (action in ('remedial','practice','one_to_one','mentor')),
  owner_id uuid not null,
  due_on date not null,
  retest_id uuid,
  note text,
  done_on date,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  unique (college_id, id),
  foreign key (college_id, owner_id) references users (college_id, id),
  foreign key (college_id, retest_id) references tests (college_id, id)
);
create table intervention_students (
  college_id uuid not null,
  intervention_id uuid not null,
  student_id uuid not null,
  primary key (intervention_id, student_id),
  foreign key (college_id, intervention_id) references interventions (college_id, id) on delete cascade,
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade
);
create table study_plan_items (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null,
  student_id uuid not null,
  day date not null,
  chapter_id text not null references chapters,
  kind text not null check (kind in ('learn','revise','practise')),
  minutes int not null check (minutes between 10 and 240),
  reason text not null,
  done boolean not null default false,
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade
);
create index on study_plan_items (student_id, day);
create table mistake_reviews (
  college_id uuid not null,
  student_id uuid not null,
  question_id uuid not null,
  stage int not null default 0,
  due_on date not null,
  last_answer text,
  last_correct boolean,
  primary key (student_id, question_id),
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade,
  foreign key (college_id, question_id) references questions (college_id, id) on delete cascade
);
create table mentor_notes (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null,
  student_id uuid not null,
  author_id uuid not null,
  body text not null,
  shared boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade
);
create table calendar_events (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references colleges on delete cascade,
  day date not null,
  title text not null,
  kind text not null check (kind in ('exam','syllabus','meeting','holiday')),
  exam_code text references exams -- set when this is the date of that exam, for countdowns
);
create table parent_messages (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null,
  student_id uuid not null,
  lang text not null,
  body text not null,
  status text not null default 'draft' check (status in ('draft','reviewed','sent')),
  created_by uuid not null,
  reviewed_by uuid,
  updated_at timestamptz not null default now(),
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade
);
create table dashboards (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references colleges on delete cascade,
  user_id uuid not null,
  name text not null,
  widgets jsonb not null,
  unique (user_id, name),
  foreign key (college_id, user_id) references users (college_id, id) on delete cascade
);
create table online_attempts (
  college_id uuid not null,
  test_id uuid not null,
  student_id uuid not null,
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  submitted_at timestamptz,
  answers jsonb not null default '{}',
  marked jsonb not null default '[]',
  times jsonb not null default '{}',
  saved_at timestamptz,
  primary key (test_id, student_id),
  foreign key (college_id, test_id) references tests (college_id, id) on delete cascade,
  foreign key (college_id, student_id) references students (college_id, id) on delete cascade
);
create table audit_log (
  id bigint generated always as identity primary key,
  college_id uuid references colleges on delete cascade,
  user_id uuid,
  user_name text,
  action text not null,
  detail jsonb not null default '{}',
  at timestamptz not null default now()
);
create index on audit_log (college_id, at desc);
