import { notFound } from 'next/navigation';
import { asUser, has, requireUser } from '@/lib/auth';
import { addPlanItem, makePlan } from '@/actions/follow';
import { plusDays, today } from '@/lib/student';
import { streamSubjects } from '@/engine/eligibility';
import { ActionForm } from '@/components/form';
import { PlanItem } from '@/components/plan-item';
import { day, Empty, Field, Head, Section, SUBJECT } from '@/components/ui';
export const metadata = { title: 'Study plan' };
export default async function Page({ searchParams }: { searchParams: Promise<{ student?: string }> }) {
  const f = await searchParams, s = await requireUser('admin', 'principal', 'mentor', 'student'), now = today(), own = has(s, 'student');
  if (!own && !/^[0-9a-f-]{36}$/.test(f.student ?? '')) notFound();
  const d = await asUser(s.userId, async (tx) => {
    const [st] = await tx`select s.*, c.stream from students s join sections c on c.id = s.section_id where ${own ? tx`s.user_id = ${s.userId}` : tx`s.id = ${f.student!}`}`;
    if (!st) return null;
    return { st, items: await tx`select p.*, c.name, c.subject_code from study_plan_items p join chapters c on c.id = p.chapter_id where p.student_id = ${st.id} and p.day between ${plusDays(now, -7)} and ${plusDays(now, 21)} order by p.day, p.id`, chapters: await tx`select id, name, subject_code from chapters where subject_code in ${tx(streamSubjects(st.stream, st.extra_biology))} order by subject_code, seq` };
  });
  if (!d) notFound();
  const edit = has(s, 'admin', 'mentor', 'student'), next = d.items.filter((i) => i.day >= now), past = d.items.filter((i) => i.day < now), done = past.filter((i) => i.done).length;
  return <div className="grid gap-9"><Head title={own ? 'Your study plan' : `Study plan for ${d.st.name}`} lead={past.length ? `${done} of ${past.length} sessions were ticked off in the last 7 days.` : 'Built from your tests: the chapters with most marks to gain, with regular revision of strong ones.'} />
    {next.length ? <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">{[...Map.groupBy(next, (i) => i.day as string)].map(([date, l]) => <section key={date} className="rule"><h2>{date === now ? 'Today' : new Date(date).toLocaleDateString('en-IN', { weekday: 'long' })} <span className="text-base font-normal text-soft">{day(date)} · {l.reduce((a, i) => a + i.minutes, 0)} min</span></h2><ul>{l.map((i) => <PlanItem key={i.id} edit={edit} item={{ id: i.id, name: i.name, subject: SUBJECT[i.subject_code].name, color: SUBJECT[i.subject_code].color, kind: i.kind, minutes: i.minutes, reason: i.reason, done: i.done }} />)}</ul></section>)}</div> : <Empty>No plan for the coming days yet.{edit && ' Make one below.'}</Empty>}
    {edit && <div className="no-print grid gap-9 lg:grid-cols-2"><Section title={next.length ? 'Make a new plan' : 'Make a plan'} how="plan"><ActionForm action={makePlan} submit={next.length ? 'Replace the unfinished sessions' : 'Make my plan'} hidden={{ student_id: d.st.id }}><Field label="Self-study time each day (minutes)" hint="Be realistic. Do not count college or tuition hours."><input name="minutes" type="number" min={30} max={360} step={15} defaultValue={90} required /></Field></ActionForm></Section>
      <Section title="Add a session"><ActionForm action={addPlanItem} submit="Add" kind="plain" reset hidden={{ student_id: d.st.id }} className="grid gap-4 sm:grid-cols-2"><Field label="Chapter" className="sm:col-span-2"><select name="chapter_id" required><option value="">Choose</option>{[...Map.groupBy(d.chapters, (c) => c.subject_code as string)].map(([k, l]) => <optgroup key={k} label={SUBJECT[k].name}>{l.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}</select></Field><Field label="Day"><input name="day" type="date" min={now} defaultValue={now} required /></Field><Field label="What"><select name="kind"><option value="learn">Learn</option><option value="practise">Practise</option><option value="revise">Revise</option></select></Field><Field label="Minutes"><input name="minutes" type="number" min={10} max={240} defaultValue={45} /></Field></ActionForm></Section></div>}</div>;
}
