'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { message, Problem, type State } from '@/lib/action';
import { asUser, audit, has, requireUser } from '@/lib/auth';
import { root } from '@/lib/db';
import { recalculate } from '@/lib/recompute';
import { writeMarks } from '@/lib/marks';
import { readResultFile } from '@/lib/result-file';
import type { Person, Sheet } from '@/engine/result-sheet';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date.');
/** Reads the file in memory and sends back what it found. Nothing is stored and nothing leaves the server. */
export async function readResult(f: FormData): Promise<State<Sheet>> {
  try { await requireUser('admin', 'lecturer'); return { data: await readResultFile(f.get('file') as File).catch((e) => { throw new Problem(e.message); }) }; } catch (e) { return { error: message(e) }; }
}
/** Students this person may enter marks for, and the subjects they teach in each section. */
export async function roster(): Promise<State<{ people: Person[]; teaches: Record<string, string[]> | null }>> {
  try {
    const s = await requireUser('admin', 'lecturer'), all = has(s, 'admin');
    return { data: await asUser(s.userId, async (tx) => {
      const mine = await tx`select section_id, subject_code from teaching_assignments where user_id = ${s.userId}`, teaches: Record<string, string[]> = {};
      for (const m of mine) (teaches[m.section_id] ??= []).push(m.subject_code);
      const rows = await tx`select s.id, s.roll_no as roll, s.name, s.section_id, c.name as section from students s join sections c on c.id = s.section_id join academic_years y on y.id = c.year_id where y.is_current and s.active order by c.name, s.roll_no`;
      return { people: rows.filter((r) => all || teaches[r.section_id]).map((r) => ({ id: r.id, roll: r.roll, name: r.name, section: r.section, section_id: r.section_id })), teaches: all ? null : teaches };
    }) };
  } catch (e) { return { error: message(e) }; }
}
const input = z.object({
  name: z.string().trim().min(1, 'Give the test a name.').max(120), held_on: date, exam_code: z.enum(['NEET', 'JEE_MAIN', 'KCET', 'BOARD']), kind: z.enum(['chapter', 'part', 'full']), duration_min: z.coerce.number('Enter the duration in minutes.').int().min(1, 'Enter the duration in minutes.').max(600), file: z.string().max(200),
  parts: z.array(z.object({ code: z.string().max(5), max: z.number('Enter the maximum marks.').positive('Maximum marks must be above zero.').max(1000) })).min(1, 'Choose the column of at least one subject.').max(7),
  rows: z.array(z.object({ student: z.uuid(), status: z.enum(['present', 'absent']), marks: z.record(z.string(), z.number().nullable()) })).min(1, 'There are no marks to save.').max(1000),
});
/** Makes the test and saves every mark in one step. If anything is wrong, neither is saved. */
export async function createFromResult(raw: unknown): Promise<State<string>> {
  try {
    const d = input.parse(raw), s = await requireUser('admin', 'lecturer');
    if (new Set(d.rows.map((r) => r.student)).size !== d.rows.length) throw new Problem('A student is in the file more than once.');
    if (new Set(d.parts.map((p) => p.code)).size !== d.parts.length) throw new Problem('A subject was chosen twice.');
    const id = await asUser(s.userId, async (tx) => {
      const [y] = await tx`select id from academic_years where is_current`;
      if (!y) throw new Problem('The admin needs to add the academic year first.');
      if ((await tx`select 1 from tests where year_id = ${y.id} and held_on = ${d.held_on} and lower(name) = lower(${d.name}) and not is_template`).length) throw new Problem('There is already a test with this name on this date. To add marks to it, open that test and choose Import. Otherwise give this one another name.');
      const sections = (await tx`select distinct section_id from students where id in ${tx(d.rows.map((r) => r.student))}`).map((r) => r.section_id as string);
      if (!has(s, 'admin')) {
        const mine = new Set((await tx`select section_id from teaching_assignments where user_id = ${s.userId}`).map((r) => r.section_id as string));
        if (!sections.length || sections.some((x) => !mine.has(x))) throw new Problem('The file has students from a section that you do not teach.');
      }
      if (!sections.length) throw new Problem('These students were not found.');
      const names = new Map((await tx`select code, name from subjects`).map((r) => [r.code as string, r.name as string]));
      const [t] = await tx`insert into tests ${tx({ college_id: s.college.id, year_id: y.id, name: d.name, held_on: d.held_on, exam_code: d.exam_code, kind: d.kind, level: 'totals', duration_min: d.duration_min, created_by: s.userId })} returning id`;
      await tx`insert into test_sections ${tx(sections.map((section_id) => ({ college_id: s.college.id, test_id: t.id, section_id })))}`;
      const parts = new Map<string, string>();
      for (const [seq, p] of d.parts.entries()) {
        if (!names.has(p.code)) throw new Problem('A subject was not found.');
        const [r] = await tx`insert into test_parts ${tx({ college_id: s.college.id, test_id: t.id, subject_code: p.code, label: names.get(p.code)!, max_marks: p.max, seq })} returning id`;
        parts.set(p.code, r.id);
      }
      await writeMarks(tx, s, t.id, d.rows.map((r) => ({ student: r.student, status: r.status, parts: Object.fromEntries(Object.entries(r.marks).filter(([, v]) => v != null).map(([c, v]) => { if (!parts.has(c)) throw new Problem('A subject was not found in this test.'); return [parts.get(c)!, v]; })) })));
      await audit(tx, s, 'test.imported', { name: d.name, file: d.file, students: d.rows.length });
      return t.id as string;
    });
    await recalculate(root(), s.college.id, id);
    revalidatePath('/', 'layout');
    return { ok: 'Saved', data: id };
  } catch (e) { return { error: message(e), at: Date.now() }; }
}
/** Takes the date printed on the result sheet for a test that exists already. */
export async function setTestDate(testId: string, held_on: string): Promise<State> {
  try {
    const s = await requireUser('admin', 'lecturer'), d = date.parse(held_on);
    await asUser(s.userId, async (tx) => {
      const r = await tx`update tests set held_on = ${d} where id = ${z.uuid().parse(testId)} and id in (select app.editable_tests()) returning id`;
      if (!r.length) throw new Problem('You cannot change this test.');
      await audit(tx, s, 'test.changed', { test: testId, held_on: d });
    });
    await recalculate(root(), s.college.id, testId);
    revalidatePath('/', 'layout');
    return { ok: 'The date has been changed.' };
  } catch (e) { return { error: message(e) }; }
}
