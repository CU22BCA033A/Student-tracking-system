'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { act, message, Problem, type State } from '@/lib/action';
import { asUser, audit, has, requireUser, type CollegeSession } from '@/lib/auth';
import { root, type Tx } from '@/lib/db';
import { recalculate, recomputeStudents, recomputeTest } from '@/lib/recompute';
import { normal, parseKey } from '@/engine/answers';
import { readSheet } from '@/lib/sheet';

const uuid = z.uuid();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date.');
const DIFF = ['easy', 'medium', 'hard'] as const, SKILL = ['recall', 'concept', 'application', 'calculation'] as const;
async function editor(testId: string, fn: (tx: Tx, s: CollegeSession, test: any) => Promise<void>) { // eslint-disable-line
  const s = await requireUser('admin', 'lecturer');
  await asUser(s.userId, async (tx) => {
    const [t] = await tx`select * from tests where id = ${uuid.parse(testId)} and id in (select app.editable_tests())`;
    if (!t) throw new Problem('You can change only tests that you made or that include a section you teach.');
    await fn(tx, s, t);
  });
  return s;
}
const refresh = (id: string) => { revalidatePath(`/tests/${id}`, 'layout'); revalidatePath('/tests'); revalidatePath('/home'); };

export const createTest = act(async (f) => {
  const s = await requireUser('admin', 'lecturer');
  const d = z.object({ name: z.string().trim().min(1, 'Give the test a name.').max(120), held_on: day, exam_code: z.enum(['NEET', 'JEE_MAIN', 'KCET', 'BOARD']), kind: z.enum(['chapter', 'part', 'full']), level: z.enum(['totals', 'chapters', 'responses']), duration_min: z.coerce.number('Enter the duration in minutes.').int().min(1).max(600) }).parse(Object.fromEntries(f));
  const sections = z.array(uuid).min(1, 'Choose at least one section.').parse(f.getAll('sections'));
  const from = f.get('template') ? uuid.parse(f.get('template')) : null;
  const id = await asUser(s.userId, async (tx) => {
    const [y] = await tx`select id from academic_years where is_current`;
    if (!y) throw new Problem('The admin needs to add the academic year first.');
    let base = d as Record<string, unknown>;
    if (from) { const [t] = await tx`select exam_code, kind, level, duration_min from tests where id = ${from}`; if (!t) throw new Problem('That saved paper was not found.'); base = { ...d, ...t }; }
    const [t] = await tx`insert into tests ${tx({ ...base, college_id: s.college.id, year_id: y.id, created_by: s.userId } as never)} returning id, level, exam_code`;
    await tx`insert into test_sections ${tx(sections.map((section_id) => ({ college_id: s.college.id, test_id: t.id, section_id })))}`;
    if (from) {
      await tx`insert into questions (college_id, test_id, no, subject_code, chapter_id, topic_id, difficulty, skill, kind, marks, negative, correct, body, options) select college_id, ${t.id}, no, subject_code, chapter_id, topic_id, difficulty, skill, kind, marks, negative, correct, body, options from questions where test_id = ${from}`;
      await tx`insert into test_parts (college_id, test_id, subject_code, chapter_id, component, label, max_marks, seq) select college_id, ${t.id}, subject_code, chapter_id, component, label, max_marks, seq from test_parts where test_id = ${from}`;
    } else {
      const subjects = (await tx`select code, name from subjects order by sort`).map((x) => ({ code: x.code as string, name: x.name as string, n: Number(f.get(`n_${x.code}`) || 0), num: Number(f.get(`num_${x.code}`) || 0) })).filter((x) => x.n > 0);
      if (d.level !== 'chapters' && !subjects.length) throw new Problem(d.level === 'totals' ? 'Enter the maximum marks for at least one subject.' : 'Enter the number of questions for at least one subject.');
      if (d.level === 'totals') await tx`insert into test_parts ${tx(subjects.map((x, seq) => ({ college_id: s.college.id, test_id: t.id, subject_code: x.code, label: x.name, max_marks: x.n, seq })))}`;
      if (d.level === 'responses') {
        const [p] = await tx`select sections from exam_patterns where exam_code = ${d.exam_code} order by year desc limit 1`;
        let no = 0;
        const rows = subjects.flatMap((x) => {
          if (x.n > 200 || x.num > x.n || x.num < 0) throw new Problem(`Check the number of questions for ${x.name}.`);
          const rule = p.sections.find((r: { subject: string }) => r.subject === x.code);
          const marks = Number(f.get('marks') || 0) || rule?.marks || 1, negative = f.get('negative') !== '' && f.get('negative') != null ? Number(f.get('negative')) : rule?.negative ?? 0;
          return Array.from({ length: x.n }, (_, i) => ({ college_id: s.college.id, test_id: t.id, no: ++no, subject_code: x.code, kind: i >= x.n - x.num ? 'num' : 'mcq', marks, negative }));
        });
        if (rows.length > 300) throw new Problem('A test can have at most 300 questions.');
        await tx`insert into questions ${tx(rows)}`;
      }
    }
    await audit(tx, s, 'test.created', { name: d.name });
    return t.id as string;
  });
  revalidatePath('/tests');
  redirect(`/tests/${id}/edit`);
});

const questionRow = z.object({ id: uuid, chapter_id: z.string().nullable(), topic_id: z.string().nullable(), difficulty: z.enum(DIFF).nullable(), skill: z.enum(SKILL).nullable(), correct: z.string().max(60), status: z.enum(['normal', 'bonus', 'removed']), marks: z.number().positive('Marks must be above zero.').max(20), negative: z.number().min(0).max(20), body: z.string().max(4000).nullable(), options: z.array(z.string().max(1000)).max(4).nullable() });
/** Saves changed questions. If marks exist, everything that depends on them is recalculated and logged. */
export async function saveQuestions(testId: string, input: unknown): Promise<State> {
  try {
    const rows = z.array(questionRow).max(300).parse(input);
    let marked = false;
    const s = await editor(testId, async (tx, s) => {
      const old = new Map((await tx`select * from questions where test_id = ${testId}`).map((q) => [q.id, q]));
      marked = (await tx`select 1 from test_entries where test_id = ${testId} limit 1`).length > 0;
      for (const r of rows) {
        const q = old.get(r.id);
        if (!q) throw new Problem('A question was not found. Reload the page.');
        const list = r.correct.split(/[,/]/).map((x) => x.trim()).filter(Boolean).map((x) => normal(x, q as never));
        if (list.some((x) => !x)) throw new Problem(`Q${q.no}: "${r.correct}" is not a valid answer.`);
        if (r.chapter_id && !r.chapter_id.startsWith(`${q.subject_code}-`)) throw new Problem(`Q${q.no}: that chapter belongs to another subject.`);
        if (r.topic_id && !r.topic_id.startsWith(`${r.chapter_id}-`)) r.topic_id = null;
        const { id, ...rest } = { ...r, correct: list as string[] };
        await tx`update questions set ${tx(rest as never)} where id = ${id}`;
        const changed = [q.correct.join() !== list.join() && `key ${q.correct.join('/') || 'none'} → ${list.join('/') || 'none'}`, q.status !== r.status && `${q.status} → ${r.status}`, (q.marks !== r.marks || q.negative !== r.negative) && `marks +${r.marks}/−${r.negative}`].filter(Boolean);
        if (marked && changed.length) await audit(tx, s, 'test.corrected', { test: testId, question: q.no, change: changed.join('; ') });
      }
    });
    if (marked) await recalculate(root(), s.college.id, testId);
    refresh(testId);
    return { ok: marked ? 'Saved. All results from this test have been recalculated.' : 'Saved.', at: Date.now() };
  } catch (e) { return { error: message(e), at: Date.now() }; }
}
export const pasteKey = act(async (f) => {
  const id = String(f.get('test_id'));
  let n = 0, marked = false;
  const s = await editor(id, async (tx, s) => {
    const qs = await tx`select id, no, kind from questions where test_id = ${id} order by no`;
    const { key, error } = parseKey(String(f.get('key') ?? ''), qs as never, Number(f.get('from') || 1));
    if (error) throw new Problem(`${error}. Nothing was changed.`);
    for (const [no, correct] of key) await tx`update questions set correct = ${correct} where test_id = ${id} and no = ${no}`;
    n = key.size;
    marked = (await tx`select 1 from test_entries where test_id = ${id} limit 1`).length > 0;
    await audit(tx, s, marked ? 'test.key_replaced' : 'test.key_entered', { test: id, questions: n });
  });
  if (marked) await recalculate(root(), s.college.id, id);
  refresh(id);
  return { ok: `Key saved for ${n} questions.${marked ? ' Results have been recalculated.' : ''}` };
});
export const saveParts = act(async (f) => {
  const id = String(f.get('test_id'));
  await editor(id, async (tx, s, t) => {
    const chapters = f.getAll('chapters').map(String), whole = f.get('whole') as string | null, max = z.coerce.number('Enter the maximum marks.').positive('Enter the maximum marks.').max(400, 'Use 400 marks or fewer.').parse(f.get('max_marks'));
    const internal = f.get('internal') as string | null;
    if (!chapters.length && !internal && !whole) throw new Problem('Choose at least one chapter.');
    if (internal && t.exam_code !== 'BOARD') throw new Problem('Practical marks belong to the board exam only.');
    const parts = await tx`select subject_code, chapter_id from test_parts where test_id = ${id} and component = 'theory'`;
    // A subject is entered either as a whole or by chapter, so that no mark counts twice
    if (whole && parts.some((p) => p.subject_code === whole)) throw new Problem('This subject is already in the test. Remove it first to change it.');
    if (chapters.length && parts.some((p) => !p.chapter_id && chapters.some((c) => c.startsWith(`${p.subject_code}-`)))) throw new Problem('That subject is entered as a whole. Remove it first to enter marks by chapter.');
    const [{ n }] = await tx`select coalesce(max(seq), 0) as n from test_parts where test_id = ${id}`;
    if (whole) {
      const [x] = await tx`select code, name from subjects where code = ${whole}`;
      if (!x) throw new Problem('Choose a subject.');
      await tx`insert into test_parts ${tx({ college_id: s.college.id, test_id: id, subject_code: x.code, chapter_id: null, component: 'theory', label: x.name, max_marks: max, seq: n + 1 })}`;
      return;
    }
    const rows = internal
      ? [{ college_id: s.college.id, test_id: id, subject_code: internal, chapter_id: null, component: 'internal', label: internal === 'MAT' || internal.startsWith('LN') ? 'Internal' : 'Practical', max_marks: max, seq: n + 1 }]
      : (await tx`select id, name, subject_code from chapters where id in ${tx(chapters)} order by seq`).map((c, i) => ({ college_id: s.college.id, test_id: id, subject_code: c.subject_code, chapter_id: c.id, component: 'theory', label: c.name, max_marks: max, seq: n + 1 + i }));
    await tx`insert into test_parts ${tx(rows as never)}`;
  });
  refresh(id);
  return { ok: 'Added.' };
});
export const removePart = act(async (f) => {
  const id = String(f.get('test_id'));
  await editor(id, async (tx) => {
    if ((await tx`select 1 from part_marks where part_id = ${uuid.parse(f.get('id'))} limit 1`).length) throw new Problem('Marks have been entered for this. Clear them first.');
    await tx`delete from test_parts where id = ${String(f.get('id'))} and test_id = ${id}`;
  });
  refresh(id);
});
export const updateTest = act(async (f) => {
  const id = String(f.get('test_id'));
  const d = z.object({ name: z.string().trim().min(1, 'Give the test a name.').max(120), held_on: day, duration_min: z.coerce.number().int().min(1).max(600) }).parse(Object.fromEntries(f));
  const online = f.get('online') === 'on';
  const when = (k: string) => { const v = String(f.get(k) ?? ''); return v ? new Date(`${v}:00+05:30`) : null; };
  const opens = when('opens_at'), closes = when('closes_at');
  if (online && (!opens || !closes || closes <= opens)) throw new Problem('Set when the online test opens and closes.');
  const s = await editor(id, async (tx, s) => {
    if (online) {
      const [q] = await tx`select count(*) as n, count(*) filter (where status <> 'removed' and cardinality(correct) = 0) as unkeyed from questions where test_id = ${id}`;
      if (!q.n) throw new Problem('Online tests need question-by-question entry.');
      if (q.unkeyed) throw new Problem(`${q.unkeyed} questions have no answer key yet. Add the key before opening the test.`);
    }
    await tx`update tests set ${tx({ ...d, online, opens_at: online ? opens : null, closes_at: online ? closes : null })} where id = ${id}`;
    await audit(tx, s, 'test.changed', { test: id });
  });
  await recalculate(root(), s.college.id, id);
  refresh(id);
  return { ok: 'Saved.' };
});
export const releaseTest = act(async (f) => {
  const id = String(f.get('test_id')), on = f.get('released') === 'yes';
  await editor(id, async (tx, s, t) => {
    if (on && t.online && t.closes_at > new Date()) throw new Problem('This online test is still open. Releasing it now would show the answers. Wait until it closes.');
    await tx`update tests set released = ${on} where id = ${id}`; await audit(tx, s, on ? 'test.released' : 'test.hidden', { test: id, name: t.name });
  });
  refresh(id);
  return { ok: on ? 'Students and parents can see their results now.' : 'Results are hidden from students and parents.' };
});
export const saveTemplate = act(async (f) => {
  const id = String(f.get('test_id'));
  await editor(id, async (tx, s) => {
    const [t] = await tx`insert into tests (college_id, year_id, name, held_on, exam_code, kind, level, duration_min, is_template, created_by) select college_id, year_id, name, held_on, exam_code, kind, level, duration_min, true, ${s.userId} from tests where id = ${id} returning id`;
    await tx`insert into questions (college_id, test_id, no, subject_code, chapter_id, topic_id, difficulty, skill, kind, marks, negative, correct, body, options) select college_id, ${t.id}, no, subject_code, chapter_id, topic_id, difficulty, skill, kind, marks, negative, correct, body, options from questions where test_id = ${id}`;
    await tx`insert into test_parts (college_id, test_id, subject_code, chapter_id, component, label, max_marks, seq) select college_id, ${t.id}, subject_code, chapter_id, component, label, max_marks, seq from test_parts where test_id = ${id}`;
  });
  refresh(id);
  return { ok: 'Saved. Choose it under "Start from a saved paper" when you make a test.' };
});
export const deleteTest = act(async (f) => {
  const id = uuid.parse(f.get('test_id'));
  const s = await requireUser('admin', 'lecturer');
  const ids = await asUser(s.userId, async (tx) => {
    const students = (await tx`select student_id from test_entries where test_id = ${id}`).map((r) => r.student_id as string);
    const [t] = await tx`delete from tests where id = ${id} returning name`;
    if (!t) throw new Problem('Only the person who made this test, or an admin, can delete it.');
    await audit(tx, s, 'test.deleted', { name: t.name });
    return students;
  });
  await recomputeStudents(root(), s.college.id, ids);
  revalidatePath('/', 'layout');
  redirect('/tests');
});

const markRow = z.object({ student: uuid, status: z.enum(['present', 'absent']).nullable(), parts: z.record(z.string(), z.number().nullable()).optional(), answers: z.record(z.string(), z.record(z.string(), z.string().max(20)).nullable()).optional() });
/** Saves every row or none, then recalculates. A cell left out is untouched; null clears it. */
export async function saveMarks(testId: string, input: unknown): Promise<State> {
  try {
    const rows = z.array(markRow).min(1).max(1000).parse(input);
    const s = await requireUser('admin', 'lecturer');
    await asUser(s.userId, async (tx) => {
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
      await audit(tx, s, 'marks.saved', { test: testId, students: rows.length });
    });
    await root().begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext(${s.college.id}))`;
      await recomputeTest(tx, s.college.id, testId);
      await recomputeStudents(tx, s.college.id, rows.map((r) => r.student));
    });
    return { ok: 'Saved', at: Date.now() };
  } catch (e) { return { error: message(e), at: Date.now() }; }
}
export async function readTable(f: FormData): Promise<State<string[][]>> {
  try { await requireUser('admin', 'lecturer'); return { data: await readSheet(f.get('file') as File).catch((e) => { throw new Problem(e.message); }) }; } catch (e) { return { error: message(e) }; }
}
export async function tagError(questionId: string, studentId: string, reason: string | null): Promise<State> {
  try {
    const s = await requireUser();
    await asUser(s.userId, async (tx) => {
      const [q] = await tx`select subject_code from questions where id = ${uuid.parse(questionId)}`;
      if (!q) throw new Problem('This question was not found.');
      if (!reason) await tx`delete from error_reasons where question_id = ${questionId} and student_id = ${uuid.parse(studentId)}`;
      else await tx`insert into error_reasons ${tx({ college_id: s.college.id, question_id: questionId, student_id: uuid.parse(studentId), subject_code: q.subject_code, reason: z.enum(['concept', 'careless', 'calculation', 'misread', 'guess', 'time']).parse(reason), tagged_by: s.userId })} on conflict (question_id, student_id) do update set reason = excluded.reason, tagged_by = excluded.tagged_by, tagged_at = now()`;
    });
    return { ok: 'Saved' };
  } catch (e) { return { error: message(e) }; }
}
