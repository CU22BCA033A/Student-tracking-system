'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { act, message, Problem, type State } from '@/lib/action';
import { asUser, audit, requireUser } from '@/lib/auth';
import { scoreAnswer } from '@/engine/scoring';
import { normal } from '@/engine/answers';
import { nextReview, weekPlan } from '@/engine/plan';
import { CAUSE_TEXT } from '@/engine/mastery';
import { toQuestion } from '@/lib/recompute';
import { ADVICE, loadStudent, today } from '@/lib/student';
import { parentMessage } from '@/lib/words';
import { WIDGETS } from '@/lib/widgets';

const uuid = z.uuid('Please choose from the list.');
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date.');
const refresh = () => revalidatePath('/', 'layout');
const plus = (day: string, n: number) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);

export const addNote = act(async (f) => {
  const s = await requireUser('admin', 'principal', 'mentor');
  const d = z.object({ student_id: uuid, body: z.string().trim().min(1, 'Write the note first.').max(2000) }).parse(Object.fromEntries(f));
  await asUser(s.userId, (tx) => tx`insert into mentor_notes ${tx({ ...d, shared: f.get('shared') === 'on', college_id: s.college.id, author_id: s.userId })}`);
  refresh();
  return { ok: 'Note added.' };
});
export const correctCause = act(async (f) => {
  const s = await requireUser('admin', 'lecturer', 'mentor');
  const cause = String(f.get('cause') ?? '');
  if (cause && !(cause in CAUSE_TEXT)) throw new Problem('Choose a reason from the list.');
  await asUser(s.userId, async (tx) => {
    const r = await tx`update mastery set cause_override = ${cause || null} where student_id = ${uuid.parse(f.get('student_id'))} and chapter_id = ${String(f.get('chapter_id'))} returning 1`;
    if (!r.length) throw new Problem('There are no results for this chapter yet.');
    await audit(tx, s, 'cause.corrected', { student: f.get('student_id'), chapter: f.get('chapter_id'), cause });
  });
  refresh();
  return { ok: 'Saved.' };
});

export const saveIntervention = act(async (f) => {
  const s = await requireUser('admin', 'principal', 'lecturer', 'mentor');
  const d = z.object({ chapter_id: z.string().min(1, 'Choose a chapter.'), action: z.enum(['remedial', 'practice', 'one_to_one', 'mentor']), owner_id: uuid, due_on: date, note: z.string().trim().max(1000) }).parse(Object.fromEntries(f));
  const students = z.array(uuid).min(1, 'Choose at least one student.').parse(f.getAll('students'));
  const id = await asUser(s.userId, async (tx) => {
    const [c] = await tx`select subject_code from chapters where id = ${d.chapter_id}`;
    if (!c) throw new Problem('Choose a chapter from the list.');
    const [i] = await tx`insert into interventions ${tx({ ...d, subject_code: c.subject_code, retest_id: f.get('retest_id') ? uuid.parse(f.get('retest_id')) : null, college_id: s.college.id, created_by: s.userId } as never)} returning id`;
    await tx`insert into intervention_students ${tx(students.map((student_id) => ({ college_id: s.college.id, intervention_id: i.id, student_id })))}`;
    await audit(tx, s, 'help.planned', { chapter: d.chapter_id, students: students.length });
    return i.id as string;
  });
  refresh();
  redirect(`/support/${id}`);
});
export const updateIntervention = act(async (f) => {
  const s = await requireUser('admin', 'principal', 'lecturer', 'mentor');
  await asUser(s.userId, async (tx) => {
    const r = await tx`update interventions set retest_id = ${f.get('retest_id') ? uuid.parse(f.get('retest_id')) : null}, done_on = ${f.get('done_on') ? date.parse(f.get('done_on')) : null}, note = ${String(f.get('note') ?? '').slice(0, 1000)} where id = ${uuid.parse(f.get('id'))} returning 1`;
    if (!r.length) throw new Problem('Only the owner of this plan, the person who made it, the principal or the admin can change it.');
  });
  refresh();
  return { ok: 'Saved.' };
});

export const makePlan = act(async (f) => {
  const s = await requireUser('admin', 'mentor', 'student');
  const id = uuid.parse(f.get('student_id')), minutes = z.coerce.number().int().min(30, 'Use at least 30 minutes a day.').max(360, 'Use 6 hours a day or less.').parse(f.get('minutes'));
  const start = today();
  await asUser(s.userId, async (tx) => {
    const v = await loadStudent(tx, s, id);
    if (!v) throw new Problem('This student was not found.');
    const by = new Map(v.chapters.map((c) => [c.id, c]));
    const items = weekPlan(v.next.map((n) => ({ id: n.id, name: n.name, cause: by.get(n.id)!.cause, reason: by.get(n.id)!.cause ? ADVICE[by.get(n.id)!.cause!] : `Possible gain about ${Math.max(1, Math.round(n.gain))} marks` })), v.chapters.filter((c) => c.band === 'strong' || c.band === 'steady').sort((a, b) => b.score! - a.score!).slice(0, 10), minutes, 7, v.paths.get('ALL')?.path);
    if (!items.length) throw new Problem('A plan needs at least one test with chapter marks or full answers.');
    await tx`delete from study_plan_items where student_id = ${id} and day >= ${start} and not done`;
    const rows = items.map((i) => ({ college_id: s.college.id, student_id: id, day: plus(start, i.day), chapter_id: i.chapter, kind: i.kind, minutes: i.minutes, reason: i.reason }));
    await tx`insert into study_plan_items ${tx(rows)}`;
  });
  refresh();
  return { ok: 'A plan for the next 7 days is ready.' };
});
export const addPlanItem = act(async (f) => {
  const s = await requireUser('admin', 'mentor', 'student');
  const d = z.object({ student_id: uuid, day: date, chapter_id: z.string().min(1, 'Choose a chapter.'), kind: z.enum(['learn', 'revise', 'practise']), minutes: z.coerce.number().int().min(10).max(240) }).parse(Object.fromEntries(f));
  await asUser(s.userId, (tx) => tx`insert into study_plan_items ${tx({ ...d, reason: 'Added by hand', college_id: s.college.id })}`);
  refresh();
  return { ok: 'Added.' };
});
export async function planItem(id: string, change: 'done' | 'undone' | 'remove'): Promise<State> {
  try {
    const s = await requireUser('admin', 'mentor', 'student');
    await asUser(s.userId, async (tx) => { if (change === 'remove') await tx`delete from study_plan_items where id = ${uuid.parse(id)}`; else await tx`update study_plan_items set done = ${change === 'done'} where id = ${uuid.parse(id)}`; });
    refresh();
    return { ok: 'Saved' };
  } catch (e) { return { error: message(e) }; }
}

export async function retryMistake(questionId: string, answer: string): Promise<State<{ correct: boolean; key: string; due: string | null }>> {
  try {
    const s = await requireUser('student');
    const data = await asUser(s.userId, async (tx) => {
      const [st] = await tx`select id from students where user_id = ${s.userId}`;
      const [q] = await tx`select * from questions where id = ${uuid.parse(questionId)}`;
      if (!st || !q) throw new Problem('This question was not found.');
      const a = normal(answer, q as never);
      if (!a) throw new Problem(q.kind === 'num' ? 'Enter a number.' : 'Choose A, B, C or D.');
      const correct = scoreAnswer(toQuestion(q), a).outcome === 'correct';
      const [old] = await tx`select stage from mistake_reviews where student_id = ${st.id} and question_id = ${q.id}`;
      const n = nextReview(old?.stage ?? 0, correct), due = n.days == null ? null : plus(today(), n.days);
      await tx`insert into mistake_reviews ${tx({ college_id: s.college.id, student_id: st.id, question_id: q.id, stage: n.stage, due_on: due ?? '2999-12-31', last_answer: a, last_correct: correct })} on conflict (student_id, question_id) do update set stage = excluded.stage, due_on = excluded.due_on, last_answer = excluded.last_answer, last_correct = excluded.last_correct`;
      return { correct, key: q.correct.join(' or ') as string, due };
    });
    return { ok: 'Saved', data };
  } catch (e) { return { error: message(e) }; }
}

export const addMaterial = act(async (f) => {
  const s = await requireUser('admin', 'principal', 'lecturer');
  const d = z.object({ chapter_id: z.string().min(1, 'Choose a chapter.'), level: z.enum(['basics', 'practice', 'challenge']), title: z.string().trim().min(1, 'Give it a title.').max(120), body: z.string().trim().max(6000), url: z.union([z.literal(''), z.url({ protocol: /^https?$/, error: 'Enter a full link that starts with https://' }).max(500)]) }).parse(Object.fromEntries(f));
  if (!d.body && !d.url) throw new Problem('Write some notes or add a link.');
  await asUser(s.userId, async (tx) => {
    const [c] = await tx`select subject_code, app.may_add_material(subject_code) as ok from chapters where id = ${d.chapter_id}`;
    if (!c?.ok) throw new Problem('You can add material only for the subjects you teach.');
    await tx`insert into study_materials ${tx({ ...d, body: d.body || null, url: d.url || null, subject_code: c.subject_code, college_id: s.college.id, created_by: s.userId } as never)}`;
  });
  refresh();
  return { ok: 'Added. Students see it beside this chapter.' };
});
export const removeMaterial = act(async (f) => { const s = await requireUser('admin', 'principal', 'lecturer'); await asUser(s.userId, (tx) => tx`delete from study_materials where id = ${uuid.parse(f.get('id'))}`); refresh(); });

export const saveEvent = act(async (f) => {
  const s = await requireUser('admin');
  const d = z.object({ day: date, title: z.string().trim().min(1, 'Give it a title.').max(120), kind: z.enum(['exam', 'syllabus', 'meeting', 'holiday']) }).parse(Object.fromEntries(f));
  await asUser(s.userId, (tx) => tx`insert into calendar_events ${tx({ ...d, exam_code: (f.get('exam_code') as string) || null, college_id: s.college.id })}`);
  refresh();
  return { ok: 'Added.' };
});
export const removeEvent = act(async (f) => { const s = await requireUser('admin'); await asUser(s.userId, (tx) => tx`delete from calendar_events where id = ${uuid.parse(f.get('id'))}`); refresh(); });

export const draftMessages = act(async (f) => {
  const s = await requireUser('admin', 'principal', 'mentor');
  const section = uuid.parse(f.get('section_id')), lang = f.get('lang') === 'kn' ? 'kn' : 'en';
  const n = await asUser(s.userId, async (tx) => {
    const list = await tx`select s.id from students s where s.section_id = ${section} and s.active and not exists (select from parent_messages m where m.student_id = s.id and m.status <> 'sent') and exists (select from results r where r.student_id = s.id) order by s.roll_no`;
    const rows = [];
    for (const st of list) { const v = await loadStudent(tx, s, st.id, undefined, true); if (v?.full) rows.push({ college_id: s.college.id, student_id: st.id, lang, body: parentMessage(v, s.college, lang), created_by: s.userId }); }
    if (rows.length) await tx`insert into parent_messages ${tx(rows)}`;
    return rows.length;
  });
  refresh();
  if (!n) throw new Problem('Nothing to prepare: these students already have unsent messages, or have no results yet.');
  return { ok: `${n} messages prepared. Read each one before sending it.` };
});
export const updateMessage = act(async (f) => {
  const s = await requireUser('admin', 'principal', 'mentor');
  const step = z.enum(['draft', 'reviewed', 'sent', 'delete']).parse(f.get('step')), id = uuid.parse(f.get('id'));
  await asUser(s.userId, async (tx) => {
    if (step === 'delete') return void (await tx`delete from parent_messages where id = ${id} and status <> 'sent'`);
    if (step === 'sent') { const r = await tx`update parent_messages set status = 'sent', updated_at = now() where id = ${id} and status = 'reviewed' returning student_id`; if (!r.length) throw new Problem('Mark the message as reviewed first.'); await audit(tx, s, 'message.marked_sent', { student: r[0].student_id }); return; }
    await tx`update parent_messages set body = ${z.string().trim().min(1, 'The message is empty.').max(3000).parse(f.get('body'))}, status = ${step}, reviewed_by = ${step === 'reviewed' ? s.userId : null}, updated_at = now() where id = ${id} and status <> 'sent'`;
  });
  refresh();
  return { ok: { draft: 'Saved.', reviewed: 'Reviewed. Copy it, send it from your phone or email, then mark it as sent.', sent: 'Marked as sent.', delete: 'Deleted.' }[step] };
});

const widget = z.object({ type: z.enum(Object.keys(WIDGETS) as [string, ...string[]]), section: z.string().max(40), subject: z.string().max(3), exam: z.string().max(10), chapter: z.string().max(20), from: z.string().max(10), to: z.string().max(10), w: z.number().int().min(1).max(3), h: z.number().int().min(1).max(3) });
export async function saveDashboard(id: string | null, name: string, widgets: unknown): Promise<State<{ id: string }>> {
  try {
    const s = await requireUser('admin', 'principal', 'lecturer', 'mentor');
    const list = z.array(widget).max(20, 'Use at most 20 widgets.').parse(widgets), title = z.string().trim().min(1, 'Give the dashboard a name.').max(60).parse(name);
    const saved = await asUser(s.userId, async (tx) => (id ? await tx`update dashboards set name = ${title}, widgets = ${tx.json(list)} where id = ${uuid.parse(id)} returning id` : await tx`insert into dashboards (college_id, user_id, name, widgets) values (${s.college.id}, ${s.userId}, ${title}, ${tx.json(list)}) returning id`)[0]);
    if (!saved) throw new Problem('This dashboard was not found.');
    revalidatePath('/dashboards');
    return { ok: 'Saved', data: { id: saved.id } };
  } catch (e) { return { error: message(e) }; }
}
export const deleteDashboard = act(async (f) => { const s = await requireUser(); await asUser(s.userId, (tx) => tx`delete from dashboards where id = ${uuid.parse(f.get('id'))}`); revalidatePath('/dashboards'); redirect('/dashboards'); });
