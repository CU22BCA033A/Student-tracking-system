import Link from 'next/link';
import { asUser, has, isWide, requireUser, type CollegeSession } from '@/lib/auth';
import { loadStudent } from '@/lib/student';
import { chapterNames, needs, pathGroups } from '@/lib/classes';
import { moved, ORDER, PATH } from '@/components/path';
import { averages, renderWidget } from '@/lib/widget-data';
import { blank } from '@/lib/widgets';
import { Profile } from '@/components/profile';
import { ParentView } from '@/components/parent-view';
import { Lines } from '@/components/charts';
import { Empty, Head, Section, SUBJECT } from '@/components/ui';
type F = { exam?: string; child?: string };
export default async function Page({ searchParams }: { searchParams: Promise<F> }) {
  const s = await requireUser(), f = await searchParams;
  if (has(s, 'student')) {
    const v = await asUser(s.userId, async (tx) => { const [me] = await tx`select id from students where user_id = ${s.userId}`; return me ? loadStudent(tx, s, me.id, f.exam) : null; });
    return v ? <Profile v={v} s={s} base="/home" /> : <Empty>Your student record was not found. Please ask your college office.</Empty>;
  }
  if (has(s, 'parent')) {
    const d = await asUser(s.userId, async (tx) => { const kids = await tx`select s.id, s.name from students s join guardians g on g.student_id = s.id where g.user_id = ${s.userId} order by s.name`, kid = kids.find((k) => k.id === f.child) ?? kids[0]; return { kids, v: kid ? await loadStudent(tx, s, kid.id, undefined, true) : null }; });
    return d.v ? <ParentView v={d.v} kids={d.kids as unknown as { id: string; name: string }[]} lang={s.lang} /> : <Empty>No student is linked to this login. Please ask the college office.</Empty>;
  }
  return <Staff s={s} />;
}
async function Staff({ s }: { s: CollegeSession }) {
  const wide = isWide(s), lecturer = has(s, 'lecturer'), mentor = has(s, 'mentor');
  const d = await asUser(s.userId, async (tx) => {
    const [count] = await tx`select (select count(*) from students where active) as students, (select count(*) from tests where not is_template) as tests`;
    const todo = has(s, 'admin', 'lecturer') ? await tx`select t.id, t.name, (select count(*) from students st join test_sections ts on ts.section_id = st.section_id where ts.test_id = t.id and st.active and not exists (select from test_entries e where e.test_id = t.id and e.student_id = st.id)) as missing from tests t where not is_template and held_on <= current_date and held_on > current_date - 45 and t.id in (select app.editable_tests()) order by held_on desc` : [];
    const gaps = wide ? (await tx`select (select count(*) from students s where active and not exists (select from consents c where c.student_id = s.id and withdrawn_on is null)) as consent, (select count(*) from students s where active and not exists (select from student_targets t where t.student_id = s.id and t.is_primary and t.goal_score is not null)) as goal, (select count(*) from tests t where not is_template and level = 'responses' and exists (select from questions q where q.test_id = t.id and q.chapter_id is null)) as untagged, (select count(*) from chapter_weightages) as weights`)[0] : null;
    const rows = await tx`select m.* from mastery m join students st on st.id = m.student_id and st.active ${lecturer && !wide ? tx`join teaching_assignments a on a.user_id = ${s.userId} and a.section_id = st.section_id and a.subject_code = m.subject_code` : tx``}`;
    const re = needs(rows, await chapterNames(tx)).filter((n) => n.low);
    const subjects = wide ? await Promise.all(['PHY', 'CHE', 'MAT', 'BIO', 'CSC'].map(async (c) => ({ c, rows: await averages(tx, { section: '', subject: c, exam: '', from: '', to: '' }) }))) : [];
    const kinds = wide ? ['track', 'compare', 'support', 'weakest', 'dates'] : lecturer ? ['weakest', 'spread', 'support', 'tests', 'dates'] : ['support', 'track', 'tests', 'dates'];
    const cards = [];
    for (const k of kinds) cards.push({ k, ...(await renderWidget(tx, s, { ...blank(k), ...(k === 'support' && { h: 2 }) })) });
    return { paths: await pathGroups(tx, s, {}), count, todo: todo.filter((t) => t.missing > 0), gaps, re, subjects, cards };
  });
  if (!d.count.students) return <><Head title={`Welcome, ${s.name}`} /><Empty action={has(s, 'admin') && <Link className="btn btn-act" href="/admin/guide">Open the setup guide</Link>}>{has(s, 'admin') ? 'Set up your college first. It takes a few minutes.' : 'No students are assigned to you yet. Please ask your college admin.'}</Empty></>;
  if (!d.count.tests) return <><Head title={`Welcome, ${s.name}`} /><Empty action={has(s, 'admin', 'lecturer') && <Link className="btn btn-act" href="/tests/new">Record the first test</Link>}>There are no tests yet. Reports appear as soon as marks are entered.</Empty></>;
  const g = d.gaps, missing = g ? [g.untagged > 0 && `${g.untagged} tests have questions without a chapter`, g.goal > 0 && `${g.goal} students have no goal marks`, g.consent > 0 && `${g.consent} students have no recorded parent consent`, !g.weights && 'No chapter weightage is loaded, so chapters count equally'].filter(Boolean) : [];
  const merged = new Map<string, { date: string; name: string; [k: string]: string | number }>();
  for (const { c, rows } of d.subjects) for (const [id, l] of Map.groupBy(rows, (r) => r.id as string)) { const e = merged.get(id) ?? { date: l[0].held_on as string, name: l[0].name as string }; e[c] = l.reduce((a, r) => a + r.avg_pct * r.n, 0) / l.reduce((a, r) => a + r.n, 0); merged.set(id, e); }
  const top = d.re[0], section = d.cards.map((c) => <Section key={c.k} title={c.title}>{c.body}</Section>);
  return <div className="grid gap-9"><Head title={top ? `${top.name} needs attention: ${top.low} of ${top.of} students are below Steady` : `Welcome, ${s.name}`} lead={mentor && !wide && !lecturer ? 'The students you mentor' : undefined}>{has(s, 'admin', 'lecturer') && <Link className="btn btn-main" href="/tests/new">New test</Link>}{(wide || lecturer) && <Link className="btn" href="/chapters">Chapters</Link>}</Head>
    {d.todo.length > 0 && <div className="note note-act"><h2>Marks to enter</h2><ul>{d.todo.slice(0, 5).map((t) => <li key={t.id}><Link href={`/tests/${t.id}/marks`}>{t.name}</Link>: {t.missing} students</li>)}</ul></div>}
    {d.paths.members.length > 0 && <Section title={d.paths.subject && d.paths.subject !== 'ALL' ? `Student groups in ${SUBJECT[d.paths.subject].name}` : 'Student groups'} how="path"><ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{ORDER.map((p) => { const l = d.paths.members.filter((m) => m.path === p), up = l.filter((m) => moved(m)?.up).length; return <li key={p} className="border-t-2 border-line pt-2"><strong className="text-2xl">{l.length}</strong><br />{l.length ? <Link href={`/groups#${p}`}>{PATH[p].group}</Link> : PATH[p].group}{up > 0 && <><br /><span className="text-good">↑ {up} moved up</span></>}</li>; })}</ul></Section>}
    <div className="grid gap-x-10 gap-y-9 lg:grid-cols-2">{section}</div>
    {merged.size > 0 && <Section title="Subject averages over time" how="scores"><Lines rows={[...merged.values()].sort((a, b) => a.date.localeCompare(b.date))} series={d.subjects.filter((x) => x.rows.length).map(({ c }, i) => ({ key: c, name: SUBJECT[c].name, color: SUBJECT[c].color, dash: i === 4 ? '6 3' : undefined }))} /></Section>}
    {missing.length > 0 && <Section title="Missing information"><ul className="list-disc pl-5">{missing.map((m) => <li key={String(m)}>{m}</li>)}</ul></Section>}</div>;
}
