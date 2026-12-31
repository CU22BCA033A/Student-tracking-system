import Link from 'next/link';
import { notFound } from 'next/navigation';
import { asUser, isWide, requireUser } from '@/lib/auth';
import { chapterScores } from '@/lib/classes';
import { interventionEffect } from '@/engine/analysis';
import { updateIntervention } from '@/actions/follow';
import { ActionForm } from '@/components/form';
import { Bar } from '@/components/profile';
import { day, Empty, Field, Head, round, Section } from '@/components/ui';
import { ACTION } from '@/lib/reasons';
export const metadata = { title: 'Extra help' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, s = await requireUser('admin', 'principal', 'lecturer', 'mentor');
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await asUser(s.userId, async (tx) => {
    const [i] = await tx`select i.*, c.name as chapter, u.name as owner, t.name as retest from interventions i join chapters c on c.id = i.chapter_id left join users u on u.id = i.owner_id left join tests t on t.id = i.retest_id where i.id = ${id}`;
    if (!i) return null;
    const made = new Date(i.created_at).toISOString().slice(0, 10);
    const students = await tx`select s.id, s.name, s.roll_no from students s join intervention_students x on x.student_id = s.id where x.intervention_id = ${id} order by s.roll_no`;
    return { i, students, before: await chapterScores(tx, s, i.chapter_id, { before: made }), after: i.retest_id ? await chapterScores(tx, s, i.chapter_id, { test: i.retest_id }) : new Map<string, number>(), tests: await tx`select id, name from tests where not is_template and held_on >= ${made} order by held_on`,
      peers: i.retest_id ? await tx`select s.id from students s join test_sections ts on ts.section_id = s.section_id where ts.test_id = ${i.retest_id} and s.active` : [] };
  });
  if (!d) notFound();
  const { i } = d, inGroup = new Set(d.students.map((x) => x.id as string)), pair = (x: string) => ({ before: d.before.get(x) ?? null, after: d.after.get(x) ?? null });
  const e = i.retest_id ? interventionEffect(d.students.map((x) => pair(x.id)), d.peers.filter((x) => !inGroup.has(x.id)).map((x) => pair(x.id))) : null;
  const mine = isWide(s) || i.owner_id === s.userId || i.created_by === s.userId;
  return <div className="grid gap-9"><Head title={`${ACTION[i.action]}: ${i.chapter}`} lead={`${i.owner ?? 'Staff'} · ${i.done_on ? `done ${day(i.done_on)}` : `due ${day(i.due_on)}`}${i.note ? ` · ${i.note}` : ''}`} />
    <Section title="Did it help?" how="effect">{!i.retest_id ? <Empty>Choose a retest below to compare before and after.</Empty> : !e ? <Empty>Waiting for marks on this chapter in {i.retest}, for students who also have earlier marks in it.</Empty> : <><p className="mb-4 max-w-3xl text-lg">{e.verdict}</p><div className="scroll" tabIndex={0}><table className="table max-w-3xl"><thead><tr><th /><th className="num">Students</th><th className="num">Before</th><th className="num">After</th><th className="num">Change</th></tr></thead><tbody>{([['Given extra help', e.group], ['Similar students, no extra help', e.others]] as const).map(([t, g]) => <tr key={t}><td>{t}</td>{g ? <><td className="num">{g.n}</td><td className="num">{round(g.before)}%</td><td className="num">{round(g.after)}%</td><td className="num"><strong>{Math.round(g.after) >= Math.round(g.before) ? '+' : ''}{Math.round(g.after) - Math.round(g.before)}</strong></td></> : <td colSpan={4} className="text-soft">Fewer than 3 to compare</td>}</tr>)}</tbody></table></div><p className="hint mt-2">Percent of marks in {i.chapter}. “Similar” means a starting score within the group’s range, plus or minus 5 points.</p></>}</Section>
    <Section title={`${d.students.length} students`}>{d.students.length ? <div className="scroll" tabIndex={0}><table className="table max-w-3xl"><thead><tr><th>Student</th><th className="num">Before</th><th className="num">After</th><th className="w-1/3" /></tr></thead><tbody>{d.students.map((x) => { const p = pair(x.id); return <tr key={x.id}><td><Link href={`/students/${x.id}/chapters/${i.chapter_id}`}>{x.name}</Link></td><td className="num">{p.before == null ? '—' : `${round(p.before)}%`}</td><td className="num">{p.after == null ? '—' : `${round(p.after)}%`}</td><td>{p.after != null && <Bar value={p.after} mark={p.before} label={`After ${round(p.after)}%`} />}</td></tr>; })}</tbody></table></div> : <Empty>None of these students are assigned to you.</Empty>}{d.after.size > 0 && <p className="hint mt-2">Bar: after. Dark line: before.</p>}</Section>
    {mine && <Section title="Update"><ActionForm action={updateIntervention} hidden={{ id }} className="grid items-end gap-4 sm:grid-cols-4"><Field label="Done on"><input type="date" name="done_on" defaultValue={i.done_on ?? ''} /></Field><Field label="Retest"><select name="retest_id" defaultValue={i.retest_id ?? ''}><option value="">Not chosen yet</option>{d.tests.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field><Field label="Note" className="sm:col-span-2"><input name="note" defaultValue={i.note ?? ''} /></Field></ActionForm></Section>}</div>;
}
