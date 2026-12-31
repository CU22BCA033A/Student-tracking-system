import 'server-only';
import { root, type Tx } from './db';
import { recomputeStudents, recomputeTest } from './recompute';
import { normal } from '@/engine/answers';
export const GRACE_SECONDS = 120; // time for a last save after a dropped connection
/** Turns a finished attempt into ordinary answers. Safe to call twice. */
async function finish(tx: Tx, college: string, test: string, student: string) {
  const [a] = await tx`update online_attempts set submitted_at = now() where test_id = ${test} and student_id = ${student} and college_id = ${college} and submitted_at is null returning answers, times`;
  if (!a) return false;
  const qs = await tx`select no, subject_code, kind from questions where test_id = ${test}`;
  await tx`insert into test_entries values (${college}, ${test}, ${student}, 'present') on conflict (test_id, student_id) do update set status = 'present'`;
  for (const [sub, l] of Map.groupBy(qs, (q) => q.subject_code as string)) {
    const answers = Object.fromEntries(l.map((q) => [q.no, normal(String(a.answers[q.no] ?? ''), q as never) ?? ''])), times = Object.fromEntries(l.map((q) => [q.no, Math.round(Number(a.times[q.no] ?? 0))]));
    await tx`insert into responses (college_id, test_id, student_id, subject_code, answers, times) values (${college}, ${test}, ${student}, ${sub}, ${tx.json(answers)}, ${tx.json(times)}) on conflict (test_id, student_id, subject_code) do update set answers = excluded.answers, times = excluded.times`;
  }
  return true;
}
export async function submit(college: string, test: string, students: string[]) {
  await root().begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext(${college}))`;
    const done: string[] = [];
    for (const s of students) if (await finish(tx, college, test, s)) done.push(s);
    if (!done.length) return;
    await recomputeTest(tx, college, test);
    await recomputeStudents(tx, college, done);
  });
}
/** Attempts whose time ran out without a submit are handed in with whatever was saved. */
export async function closeExpired(college: string) {
  const rows = await root()`select test_id, student_id from online_attempts where college_id = ${college} and submitted_at is null and ends_at < now() - ${GRACE_SECONDS} * interval '1 second'`;
  for (const [t, l] of Map.groupBy(rows, (r) => r.test_id as string)) await submit(college, t, l.map((r) => r.student_id as string));
}
