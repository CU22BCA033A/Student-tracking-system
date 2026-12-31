import { asUser, has, isWide, requireUser } from '@/lib/auth';
import { saveIntervention } from '@/actions/follow';
import { plusDays, today } from '@/lib/student';
import { ActionForm } from '@/components/form';
import { Empty, Field, Head, SUBJECT } from '@/components/ui';
import { ACTION } from '@/lib/reasons';
export const metadata = { title: 'Plan extra help' };
export default async function Page({ searchParams }: { searchParams: Promise<{ chapter?: string; section?: string; students?: string }> }) {
  const f = await searchParams, s = await requireUser('admin', 'principal', 'lecturer', 'mentor'), picked = new Set((f.students ?? '').split(',').filter(Boolean));
  const d = await asUser(s.userId, async (tx) => ({
    students: await tx`select s.id, s.name, s.roll_no, s.section_id, c.name as section, m.band from students s join sections c on c.id = s.section_id left join mastery m on m.student_id = s.id and m.chapter_id = ${f.chapter ?? ''} where s.active order by c.name, s.roll_no`,
    chapters: await tx`select id, name, subject_code, class_year from chapters ${isWide(s) || has(s, 'mentor') ? tx`` : tx`where subject_code in (select subject_code from teaching_assignments where user_id = ${s.userId})`} order by subject_code, seq`,
    staff: await tx`select id, name from users where active and roles && '{admin,principal,lecturer,mentor}' order by name`, tests: await tx`select id, name, held_on from tests where not is_template and held_on >= ${plusDays(today(), -14)} order by held_on`,
  }));
  if (!d.students.length) return <><Head title="Plan extra help" /><Empty>No students are assigned to you yet.</Empty></>;
  const on = (x: (typeof d.students)[number]) => picked.size ? picked.has(x.id) : f.section === x.section_id && (x.band === 'weak' || x.band === 'needs');
  return <><Head title="Plan extra help" lead="Choose a retest to see afterwards whether it helped." /><ActionForm action={saveIntervention} submit="Save plan" className="grid max-w-4xl gap-6">
    <div className="grid gap-4 sm:grid-cols-2"><Field label="Chapter"><select name="chapter_id" defaultValue={f.chapter ?? ''} required><option value="">Choose</option>{[...Map.groupBy(d.chapters, (c) => c.subject_code as string)].map(([sub, l]) => <optgroup key={sub} label={SUBJECT[sub].name}>{l.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}</select></Field>
      <Field label="What will you do?"><select name="action">{Object.entries(ACTION).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Field><Field label="Who runs it"><select name="owner_id" defaultValue={s.userId}>{d.staff.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field><Field label="Due"><input type="date" name="due_on" defaultValue={plusDays(today(), 7)} required /></Field>
      <Field label="Retest (can be added later)"><select name="retest_id"><option value="">Not chosen yet</option>{d.tests.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field><Field label="Note (optional)"><input name="note" maxLength={1000} /></Field></div>
    <fieldset><legend className="mb-2 font-semibold">Students</legend>{[...Map.groupBy(d.students, (x) => x.section as string)].map(([sec, l]) => <details key={sec} open={l.some(on) || d.students.length < 60} className="border-t border-line py-2"><summary className="font-semibold">{sec} <span className="font-normal text-soft">{l.filter(on).length > 0 && `${l.filter(on).length} chosen to start with`}</span></summary><div className="mt-2 grid gap-1.5 sm:grid-cols-3">{l.map((x) => <label key={x.id} className="flex items-center gap-2"><input type="checkbox" name="students" value={x.id} defaultChecked={on(x)} />{x.name} <span className="hint">{x.roll_no}</span></label>)}</div></details>)}</fieldset></ActionForm></>;
}
