import Link from 'next/link';
import { asUser, requireUser } from '@/lib/auth';
import { today } from '@/lib/student';
import { day, Empty, Head, Section } from '@/components/ui';
import { ACTION } from '@/lib/reasons';
export const metadata = { title: 'Extra help' };
export default async function Page() {
  const s = await requireUser('admin', 'principal', 'lecturer', 'mentor'), now = today();
  const d = await asUser(s.userId, async (tx) => ({
    flags: await tx`select f.*, s.name, s.roll_no, c.name as section from support_flags f join students s on s.id = f.student_id and s.active join sections c on c.id = s.section_id order by f.score desc limit 200`,
    plans: await tx`select i.*, c.name as chapter, u.name as owner, (select count(*) from intervention_students x where x.intervention_id = i.id) as n from interventions i join chapters c on c.id = i.chapter_id left join users u on u.id = i.owner_id order by (i.done_on is null) desc, i.due_on desc limit 100`,
  }));
  return <div className="grid gap-10"><Head title={d.flags.length ? `${d.flags.length} students could use support` : 'No students are flagged right now'} lead="This list is private to staff. Each reason is shown, so you can judge for yourself."><Link className="btn btn-main" href="/support/new">Plan extra help</Link></Head>
    <Section title="Plans">{d.plans.length ? <div className="scroll" tabIndex={0}><table className="table"><thead><tr><th>Chapter</th><th>What</th><th>Who runs it</th><th className="num">Your students</th><th>Status</th></tr></thead><tbody>{d.plans.map((p) => <tr key={p.id}><td><Link href={`/support/${p.id}`}>{p.chapter}</Link></td><td>{ACTION[p.action]}</td><td>{p.owner ?? '—'}</td><td className="num">{p.n}</td><td>{p.done_on ? `Done ${day(p.done_on)}` : p.due_on < now ? <span className="text-bad">! Was due {day(p.due_on)}</span> : `Due ${day(p.due_on)}`}</td></tr>)}</tbody></table></div> : <Empty>No extra help has been planned yet.</Empty>}</Section>
    <Section title="Students to look at" how="support">{d.flags.length ? <ul>{d.flags.map((f) => <li key={f.student_id} className="grid gap-1 border-t border-line py-2.5 sm:grid-cols-[14rem_1fr_auto] sm:gap-4"><span><Link href={`/students/${f.student_id}`}><strong>{f.name}</strong></Link><br /><span className="hint">{f.section} · {f.roll_no}</span></span><ul className="list-disc pl-5">{f.reasons.map((r: { text: string }) => <li key={r.text}>{r.text}</li>)}</ul><Link className="btn btn-sm self-start" href={`/support/new?students=${f.student_id}`}>Plan help</Link></li>)}</ul> : <Empty>Students appear here after a sustained fall, repeated absence, a large gap to their goal, or pass risk.</Empty>}</Section></div>;
}
