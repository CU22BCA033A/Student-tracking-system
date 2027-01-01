import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql, TransactionSql } from 'postgres';
import { connect } from '../scripts/connect';
import { migrate } from '../scripts/migrate';

// A disposable database: everything in it is dropped before the run.
const URL_ = process.env.TEST_DATABASE_URL ?? 'postgres://abhyasa:local@localhost:5544/abhyasa_test';
let sql: Sql;
const id: Record<string, string> = {};
const as = <T,>(user: string, fn: (tx: TransactionSql) => Promise<T>) => sql.begin(async (tx) => {
  await tx`select set_config('role', 'app_user', true), set_config('app.user_id', ${id[user]}, true)`;
  return fn(tx);
}) as Promise<T>;
const MARKS = ['test_entries', 'part_marks', 'responses', 'results', 'mastery', 'predictions', 'support_flags', 'error_reasons', 'actual_results', 'study_plan_items', 'mentor_notes', 'parent_messages', 'consents', 'student_targets', 'student_paths'] as const;

async function college(c: string) {
  [{ id: id[c] }] = await sql`insert into colleges (slug, name, short_name, code, town, district, email, phone, status) values (${c}, ${`College ${c}`}, ${c}, ${c}, 't', 'd', 'e', 'p', 'approved') returning id`;
  const user = async (key: string, roles: string[]) => { [{ id: id[c + key] }] = await sql`insert into users (college_id, login, name, password_hash, roles) values (${id[c]}, ${`${c}-${key}`}, ${key}, 'x', ${roles}) returning id`; };
  for (const [k, r] of [['admin', 'admin'], ['principal', 'principal'], ['lecturer', 'lecturer'], ['outsider', 'lecturer'], ['mentor', 'mentor'], ['student', 'student'], ['student2', 'student'], ['parent', 'parent']]) await user(k, [r]);
  const [{ id: year }] = await sql`insert into academic_years (college_id, name, starts_on, ends_on, is_current) values (${id[c]}, '2026-27', '2026-06-01', '2027-04-30', true) returning id`;
  [{ id: id[`${c}section`] }] = await sql`insert into sections (college_id, year_id, name, class_year, stream) values (${id[c]}, ${year}, 'A', 2, 'PCMB') returning id`;
  for (const k of ['student', 'student2']) [{ id: id[`${c}${k}Row`] }] = await sql`insert into students (college_id, user_id, section_id, roll_no, name) values (${id[c]}, ${id[c + k]}, ${id[`${c}section`]}, ${k}, ${k}) returning id`;
  await sql`insert into teaching_assignments values (${id[c]}, ${id[`${c}lecturer`]}, ${id[`${c}section`]}, 'PHY')`;
  await sql`insert into guardians values (${id[c]}, ${id[`${c}parent`]}, ${id[`${c}studentRow`]})`;
  await sql`insert into mentor_assignments values (${id[c]}, ${id[`${c}mentor`]}, ${id[`${c}studentRow`]})`;
  const [{ id: test }] = await sql`insert into tests (college_id, year_id, name, held_on, exam_code, kind, level, released) values (${id[c]}, ${year}, 'T', '2026-07-01', 'NEET', 'part', 'responses', true) returning id`;
  id[`${c}test`] = test;
  const [{ id: hidden }] = await sql`insert into tests (college_id, year_id, name, held_on, exam_code, kind, level) values (${id[c]}, ${year}, 'Hidden', '2026-08-01', 'NEET', 'part', 'responses') returning id`;
  await sql`insert into test_sections values (${id[c]}, ${test}, ${id[`${c}section`]}), (${id[c]}, ${hidden}, ${id[`${c}section`]})`;
  const [{ id: q }] = await sql`insert into questions (college_id, test_id, no, subject_code, marks, correct) values (${id[c]}, ${test}, 1, 'PHY', 4, '{A}') returning id`;
  await sql`insert into questions (college_id, test_id, no, subject_code, marks, correct) values (${id[c]}, ${hidden}, 1, 'PHY', 4, '{B}')`;
  const [{ id: part }] = await sql`insert into test_parts (college_id, test_id, subject_code, label, max_marks, seq) values (${id[c]}, ${test}, 'PHY', 'P', 10, 1) returning id`;
  for (const k of ['studentRow', 'student2Row']) {
    const s = id[c + k];
    await sql`insert into test_entries values (${id[c]}, ${test}, ${s}, 'present')`;
    await sql`insert into part_marks values (${id[c]}, ${part}, ${s}, 'PHY', 5)`;
    for (const sub of ['PHY', 'CHE']) {
      await sql`insert into responses (college_id, test_id, student_id, subject_code, answers) values (${id[c]}, ${test}, ${s}, ${sub}, '{}')`;
      await sql`insert into results (college_id, test_id, student_id, subject_code, marks, max_marks) values (${id[c]}, ${test}, ${s}, ${sub}, 1, 4)`;
    }
    for (const ch of ['PHY-2-01', 'CHE-2-01']) await sql`insert into mastery (college_id, student_id, chapter_id, subject_code, band, confidence, questions, tests) values (${id[c]}, ${s}, ${ch}, ${ch.slice(0, 3)}, 'weak', 'low', 5, 1)`;
    await sql`insert into predictions (college_id, student_id, exam_code, max_score, confidence, detail, engine_version) values (${id[c]}, ${s}, 'NEET', 720, 'low', '{}', '1')`;
    for (const sub of ['ALL', 'PHY', 'CHE']) await sql`insert into student_paths (college_id, student_id, subject_code, path, reason) values (${id[c]}, ${s}, ${sub}, 'build', 'r')`;
    await sql`insert into support_flags (college_id, student_id, reasons, score) values (${id[c]}, ${s}, '[]', 1)`;
    await sql`insert into error_reasons (college_id, question_id, student_id, subject_code, reason, tagged_by) values (${id[c]}, ${q}, ${s}, 'PHY', 'guess', ${id[`${c}admin`]})`;
    await sql`insert into actual_results (college_id, student_id, exam_code, exam_year, score) values (${id[c]}, ${s}, 'NEET', 2026, 400)`;
    await sql`insert into study_plan_items (college_id, student_id, day, chapter_id, kind, minutes, reason) values (${id[c]}, ${s}, now(), 'PHY-2-01', 'learn', 30, 'r')`;
    await sql`insert into mentor_notes (college_id, student_id, author_id, body) values (${id[c]}, ${s}, ${id[`${c}mentor`]}, 'private')`;
    await sql`insert into parent_messages (college_id, student_id, lang, body, created_by) values (${id[c]}, ${s}, 'en', 'm', ${id[`${c}mentor`]})`;
    await sql`insert into consents (college_id, student_id, guardian_name, purpose, given_on) values (${id[c]}, ${s}, 'g', 'p', now())`;
    await sql`insert into student_targets (college_id, student_id, exam_code, exam_year) values (${id[c]}, ${s}, 'NEET', 2027)`;
  }
  await sql`insert into study_materials (college_id, chapter_id, subject_code, level, title, body, created_by) values (${id[c]}, 'PHY-2-01', 'PHY', 'basics', 'm', 'b', ${id[`${c}admin`]})`;
  await sql`insert into cohort_stats values (${id[c]}, ${test}, ${id[`${c}section`]}, 'PHY', 2, 50)`;
}
beforeAll(async () => {
  if (!/_test$/.test(new URL(URL_).pathname)) throw new Error('TEST_DATABASE_URL must name a database ending in _test');
  sql = connect(URL_);
  await sql.unsafe('drop schema if exists app cascade; drop schema public cascade; create schema public');
  await migrate(URL_, () => {});
  await college('a'); await college('b');
  [{ id: id.owner }] = await sql`insert into users (login, name, password_hash, roles) values ('owner', 'Owner', 'x', '{owner}') returning id`;
}, 30000);
afterAll(() => sql?.end());

const ROLES = ['admin', 'principal', 'lecturer', 'outsider', 'mentor', 'student', 'parent'];
describe('colleges are separate', () => {
  it('every college-owned table hides the other college, for every role', async () => {
    const tables = (await sql`select table_name from information_schema.columns where table_schema = 'public' and column_name = 'college_id'`).map((r) => r.table_name as string);
    expect(tables.length).toBeGreaterThan(30);
    for (const role of ROLES) for (const t of tables) {
      const [{ ok }] = await sql`select has_any_column_privilege('app_user', ${`public.${t}`}, 'select') as ok`;
      if (!ok) continue;
      const rows = await as(`a${role}`, (tx) => tx`select count(*) filter (where college_id = ${id.b}) as other from ${tx(t)}`);
      expect(rows[0].other, `${role} on ${t}`).toBe(0);
    }
  }, 30000);
  it('every table has row-level security on', async () => {
    expect(await sql`select relname from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace and not relrowsecurity`).toHaveLength(0);
  });
  it('an admin cannot change or add rows in another college', async () => {
    expect((await as('aadmin', (tx) => tx`update students set name = 'x' where id = ${id.bstudentRow} returning id`))).toHaveLength(0);
    expect((await as('aadmin', (tx) => tx`delete from tests where id = ${id.btest} returning id`))).toHaveLength(0);
    await expect(as('aadmin', (tx) => tx`insert into calendar_events (college_id, day, title, kind) values (${id.b}, now(), 'x', 'exam')`)).rejects.toThrow(/row-level security/);
  });
  it('a row cannot link to another college, even with full access', async () => {
    await expect(sql`insert into test_entries values (${id.a}, ${id.atest}, ${id.bstudentRow}, 'present')`).rejects.toThrow(/foreign key/);
  });
  it('a suspended college sees nothing', async () => {
    await as('owner', (tx) => tx`select app.decide_college(${id.b}, 'suspended', 'test')`);
    expect(await as('badmin', (tx) => tx`select id from students`)).toHaveLength(0);
    await as('owner', (tx) => tx`select app.decide_college(${id.b}, 'approved', null)`);
    expect(await as('badmin', (tx) => tx`select id from students`)).toHaveLength(2);
  });
});

describe('inside a college', () => {
  it('a lecturer sees paths only in their own subject and adds material only for it', async () => {
    expect((await as('alecturer', (tx) => tx`select distinct subject_code from student_paths`)).map((r) => r.subject_code)).toEqual(['PHY']);
    expect(await as('aoutsider', (tx) => tx`select 1 from student_paths`)).toHaveLength(0);
    const add = (who: string, chapter: string, college = id.a) => as(who, (tx) => tx`insert into study_materials (college_id, chapter_id, subject_code, level, title, body, created_by) values (${college}, ${chapter}, ${chapter.slice(0, 3)}, 'basics', 't', 'b', ${id[who]}) returning id`);
    expect(await add('alecturer', 'PHY-2-01')).toHaveLength(1);
    await expect(add('alecturer', 'CHE-2-01')).rejects.toThrow(/row-level security/);
    await expect(add('astudent', 'PHY-2-01')).rejects.toThrow(/row-level security/);
    await expect(add('aadmin', 'PHY-2-01', id.b)).rejects.toThrow(/row-level security/);
    expect(await as('alecturer', (tx) => tx`delete from study_materials where title = 'm' returning id`)).toHaveLength(0);
  });
  it.each(['student', 'parent'])('%s sees only their own record', async (role) => {
    for (const t of MARKS) {
      const rows = await as(`a${role}`, (tx) => tx`select student_id from ${tx(t)}`);
      expect(rows.filter((r) => r.student_id !== id.astudentRow), t).toHaveLength(0);
    }
    expect(await as(`a${role}`, (tx) => tx`select id from students`)).toHaveLength(1);
    expect(await as(`a${role}`, (tx) => tx`select * from support_flags`)).toHaveLength(0);
    expect(await as(`a${role}`, (tx) => tx`select * from mentor_notes`)).toHaveLength(0);
  });
  it('an unassigned lecturer sees no student data at all', async () => {
    for (const t of MARKS) expect(await as('aoutsider', (tx) => tx`select 1 from ${tx(t)}`), t).toHaveLength(0);
    expect(await as('aoutsider', (tx) => tx`select id from students`)).toHaveLength(0);
  });
  it('a lecturer sees only their own subject', async () => {
    for (const t of ['responses', 'results', 'mastery'] as const) {
      const rows = await as('alecturer', (tx) => tx`select subject_code from ${tx(t)}`);
      expect(rows.length).toBe(2);
      expect(rows.every((r) => r.subject_code === 'PHY'), t).toBe(true);
    }
    await expect(as('alecturer', (tx) => tx`insert into responses (college_id, test_id, student_id, subject_code, answers) values (${id.a}, ${id.atest}, ${id.astudentRow}, 'BIO', '{}')`)).rejects.toThrow(/row-level security/);
  });
  it('a mentor sees assigned students only, in every subject', async () => {
    const rows = await as('amentor', (tx) => tx`select student_id, subject_code from results`);
    expect(rows.map((r) => r.subject_code).sort()).toEqual(['CHE', 'PHY']);
    expect(rows.every((r) => r.student_id === id.astudentRow)).toBe(true);
  });
  it('students cannot see answer keys before release, or averages of tiny groups', async () => {
    expect(await as('astudent', (tx) => tx`select correct from questions`)).toHaveLength(1);
    expect(await as('astudent', (tx) => tx`select * from cohort_stats`)).toHaveLength(0);
  });
  it('families cannot change marks', async () => {
    for (const role of ['astudent', 'aparent']) expect(await as(role, (tx) => tx`update responses set answers = '{"1":"A"}' returning 1`)).toHaveLength(0);
    await expect(as('astudent', (tx) => tx`update results set marks = 4`)).rejects.toThrow(/permission denied/);
  });
  it('nobody can read password hashes, sessions or approve their own college', async () => {
    await expect(as('aadmin', (tx) => tx`select password_hash from users`)).rejects.toThrow(/permission denied/);
    await expect(as('aadmin', (tx) => tx`select * from sessions`)).rejects.toThrow(/permission denied/);
    await expect(as('aadmin', (tx) => tx`update colleges set status = 'approved'`)).rejects.toThrow(/permission denied/);
    await expect(as('aadmin', (tx) => tx`select app.decide_college(${id.a}, 'approved', null)`)).rejects.toThrow(/platform owner/);
    await expect(as('aadmin', (tx) => tx`insert into users (college_id, login, name, password_hash, roles) values (null, 'evil', 'e', 'x', '{owner}')`)).rejects.toThrow(/row-level security/);
  });
  it('the audit log cannot be changed', async () => {
    await expect(as('aadmin', (tx) => tx`delete from audit_log`)).rejects.toThrow(/permission denied/);
  });
});
it('the platform owner sees counts but no student data', async () => {
  const rows = await as('owner', (tx) => tx`select * from app.owner_colleges()`);
  expect(rows).toHaveLength(2); expect(rows[0].students).toBe(2);
  for (const t of [...MARKS, 'students', 'tests']) expect(await as('owner', (tx) => tx`select 1 from ${tx(t)}`), t).toHaveLength(0);
  expect(await as('aadmin', (tx) => tx`select * from app.owner_colleges()`)).toHaveLength(0);
});
