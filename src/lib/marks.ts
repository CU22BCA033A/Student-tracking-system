import 'server-only';
import { z } from 'zod';
import { Problem } from './action';
import { has, type CollegeSession } from './auth';
import { root, type Tx } from './db';
import { normal } from '@/engine/answers';

const uuid = z.uuid();
export const markRow = z.object({ student: uuid, status: z.enum(['present', 'absent']).nullable(), parts: z.record(z.string(), z.number().nullable()).optional(), answers: z.record(z.string(), z.record(z.string(), z.string().max(20)).nullable()).optional() });
export type MarkRow = z.infer<typeof markRow>;
/** Writes marks for a test inside one transaction. A cell left out is untouched; null clears it. */
export async function writeMarks(tx: Tx, s: CollegeSession, testId: string, rows: MarkRow[]) {
  const [t] = await tx`select id from tests where id = ${uuid.parse(testId)} and id in (select app.editable_tests())`;
  if (!t) throw new Problem('You cannot enter marks for this test.');
  const parts = new Map((await tx`select * from test_parts where test_id = ${testId}`).map((p) => [p.id as string, p]));
  const qs = await tx`select no, subject_code, kind from questions where test_id = ${testId}`;
  const allowed = new Set((await tx`select s.id from students s join test_sections ts on ts.section_id = s.section_id where ts.test_id = ${testId}`).map((r) => r.id as string));
  for (const r of rows) {
    if (!allowed.has(r.student)) throw new Problem('One of these students is not in a section that took this test.');
    if (r.status !== 'present') {
      await tx`delete from part_marks where student_id = ${r.student} and part_id in (select id from test_parts where test_id = ${testId})`;
      await tx`delete from responses where student_id = ${r.student} and test_id = ${testId}`;
    }
    for (const [pid, marks] of Object.entries(r.status === 'present' ? r.parts ?? {} : {})) {
      const p = parts.get(pid);
      if (!p) throw new Problem('A column was not found. Reload the page.');
      if (marks != null && (marks > p.max_marks || marks < -p.max_marks)) throw new Problem(`${p.label}: marks must be ${p.max_marks} or less.`);
      if (marks == null) await tx`delete from part_marks where part_id = ${pid} and student_id = ${r.student}`;
      else await tx`insert into part_marks ${tx({ college_id: s.college.id, part_id: pid, student_id: r.student, subject_code: p.subject_code, marks })} on conflict (part_id, student_id) do update set marks = excluded.marks`;
    }
    for (const [subject, answers] of Object.entries(r.status === 'present' ? r.answers ?? {} : {})) {
      if (answers == null) { await tx`delete from responses where test_id = ${testId} and student_id = ${r.student} and subject_code = ${subject}`; continue; }
      const mine = qs.filter((q) => q.subject_code === subject);
      if (!mine.length) throw new Problem('A subject was not found in this test.');
      const clean = Object.fromEntries(mine.map((q) => { const a = normal(answers[q.no] ?? '', q as never); if (a == null) throw new Problem(`Q${q.no}: "${answers[q.no]}" is not a valid answer.`); return [q.no, a]; }));
      await tx`insert into responses (college_id, test_id, student_id, subject_code, answers) values (${s.college.id}, ${testId}, ${r.student}, ${subject}, ${tx.json(clean)}) on conflict (test_id, student_id, subject_code) do update set answers = excluded.answers`;
    }
  }
  // Another subject's lecturer may already have entered marks, which this user cannot see
  const others = await root()`select distinct st.name from students st where st.college_id = ${s.college.id} and st.id in ${root()(rows.map((r) => r.student))} and (exists (select from responses r where r.student_id = st.id and r.test_id = ${testId} and r.subject_code not in (select subject_code from teaching_assignments where user_id = ${s.userId} and section_id = st.section_id)) or exists (select from part_marks m join test_parts p on p.id = m.part_id where m.student_id = st.id and p.test_id = ${testId} and p.subject_code not in (select subject_code from teaching_assignments where user_id = ${s.userId} and section_id = st.section_id)))`;
  const absent = new Set(rows.filter((r) => r.status === 'absent').map((r) => r.student));
  if (absent.size && others.length && !has(s, 'admin')) {
    const clash = await tx`select name from students where id in ${tx([...absent])} and name in ${tx(others.map((o) => o.name))}`;
    if (clash.length) throw new Problem(`${clash[0].name} has marks in another subject for this test, so cannot be marked absent for the whole test. Leave your cell empty instead.`);
  }
  const keep = new Set(others.map((o) => o.name as string));
  for (const r of rows) {
    if (r.status) await tx`insert into test_entries values (${s.college.id}, ${testId}, ${r.student}, ${r.status}) on conflict (test_id, student_id) do update set status = excluded.status`;
    else if (!keep.size || has(s, 'admin') || !(await tx`select 1 from students where id = ${r.student} and name in ${tx([...keep])}`).length) await tx`delete from test_entries where test_id = ${testId} and student_id = ${r.student}`;
  }
}
