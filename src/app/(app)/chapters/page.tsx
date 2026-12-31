import Link from 'next/link';
import { asUser, requireUser } from '@/lib/auth';
import { chapterNames, groups, needs } from '@/lib/classes';
import { BAND, cause, Empty, Head, round, Section, SUBJECT } from '@/components/ui';
import type { Band } from '@/engine/types';
export const metadata = { title: 'Chapters' };
export default async function Page({ searchParams }: { searchParams: Promise<{ section?: string; subject?: string }> }) {
  const f = await searchParams, s = await requireUser('admin', 'principal', 'lecturer');
  const d = await asUser(s.userId, async (tx) => {
    const sections = await tx`select distinct c.id, c.name, c.class_year from sections c join students s on s.section_id = c.id where s.active order by c.class_year, c.name`;
    const section = sections.find((x) => x.id === f.section) ?? sections[0];
    if (!section) return null;
    const students = await tx`select id, roll_no, name from students where section_id = ${section.id} and active order by roll_no`;
    const all = await tx`select m.* from mastery m join students s on s.id = m.student_id where s.section_id = ${section.id} and s.active`;
    const subjects = [...new Set(all.map((m) => m.subject_code as string))].sort();
    const subject = subjects.includes(f.subject ?? '') ? f.subject! : subjects[0];
    return { sections, section, students, subjects, subject, rows: all.filter((m) => m.subject_code === subject), names: await chapterNames(tx), chapters: subject ? await tx`select id, name, class_year from chapters where subject_code = ${subject} order by seq` : [] };
  });
  if (!d) return <><Head title="Chapters" /><Empty>No students are assigned to you yet.</Empty></>;
  const cell = new Map(d.rows.map((m) => [`${m.chapter_id}|${m.student_id}`, m])), shown = d.chapters.filter((c) => d.rows.some((m) => m.chapter_id === c.id));
  const re = needs(d.rows, d.names), gs = groups(d.rows, d.names).slice(0, 8), who = new Map(d.students.map((x) => [x.id as string, x.name as string]));
  return <div className="grid gap-10"><Head title={re.length && re[0].low ? `Reteach ${re[0].name} first in ${d.section.name}` : `Chapters in ${d.section.name}`} lead={re.length && re[0].low ? `${re[0].low} of ${re[0].of} students are below Steady in it.` : undefined} />
    <form className="-mt-5 flex flex-wrap items-end gap-3"><label className="field"><span>Section</span><select name="section" defaultValue={d.section.id}>{d.sections.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label className="field"><span>Subject</span><select name="subject" defaultValue={d.subject}>{d.subjects.map((x) => <option key={x} value={x}>{SUBJECT[x].name}</option>)}</select></label><button className="btn">Show</button></form>
    {!shown.length ? <Empty>No chapter data yet. It appears after a test with chapter marks or full answers.</Empty> : <>
      <div className="grid gap-10 lg:grid-cols-2"><Section title="What to reteach" how="reteach"><ol>{re.filter((n) => n.low).slice(0, 8).map((n) => <li key={n.chapter} className="flex items-start justify-between gap-3 border-t border-line py-2"><span><strong>{n.name}</strong><br /><span className="text-soft">{n.low} of {n.of} students below Steady{n.cause && `; often: ${cause(n.cause)!.toLowerCase()}`}</span></span><Link className="btn btn-sm shrink-0" href={`/support/new?chapter=${n.chapter}&section=${d.section.id}`}>Plan help</Link></li>)}</ol></Section>
        <Section title="Students with the same weakness" how="groups">{gs.length ? <ul>{gs.map((g) => <li key={g.chapter + g.cause} className="flex items-start justify-between gap-3 border-t border-line py-2"><span><strong>{g.name}</strong>: {cause(g.cause)!.toLowerCase()}<br /><span className="text-soft">{g.students.length} students: {g.students.slice(0, 4).map((x) => who.get(x)).join(', ')}{g.students.length > 4 && ` and ${g.students.length - 4} more`}</span></span><Link className="btn btn-sm shrink-0" href={`/support/new?chapter=${g.chapter}&students=${g.students.join(',')}`}>Plan help</Link></li>)}</ul> : <Empty>No group of 3 or more shares a clear reason yet.</Empty>}</Section></div>
      <Section title="Every student and chapter" how="mastery"><ul className="mb-3 flex flex-wrap gap-2">{(Object.keys(BAND) as Band[]).map((b) => <li key={b} className={`tag band-${b}`}><span aria-hidden>{BAND[b].mark}</span>{BAND[b].name}</li>)}</ul>
        <div className="scroll max-h-[75vh] overflow-y-auto border border-line" tabIndex={0}><table className="border-separate border-spacing-0 text-sm"><thead><tr><th className="sticky left-0 top-0 z-[2] bg-sunk px-2 text-left align-bottom">Chapter</th><th className="sticky top-0 z-[1] bg-sunk px-1 align-bottom">Average</th>{d.students.map((x) => <th key={x.id} className="sticky top-0 z-[1] bg-sunk px-0 py-1 align-bottom font-normal" title={x.name}><Link href={`/students/${x.id}`} className="inline-block no-underline" style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>{x.roll_no}<span className="sr-only"> {x.name}</span></Link></th>)}</tr></thead>
          <tbody>{shown.map((c) => { const m = re.find((n) => n.chapter === c.id); return <tr key={c.id}><th scope="row" className="sticky left-0 z-[1] w-32 min-w-32 border-t border-line bg-surface px-2 py-1 text-left font-normal sm:w-60 sm:min-w-60">{c.name}</th><td className="border-t border-line px-1 text-center font-semibold">{m ? round(m.mean) : '—'}</td>{d.students.map((x) => { const v = cell.get(`${c.id}|${x.id}`), b = (v?.band ?? 'untested') as Band; return <td key={x.id} className="p-0"><Link href={`/students/${x.id}/chapters/${c.id}`} title={`${x.name}, ${c.name}: ${BAND[b].name}${v?.score != null ? ` (${round(v.score)})` : ''}`} className={`band-${b} flex h-7 w-7 items-center justify-center border border-surface text-xs no-underline`}>{v?.score != null ? round(v.score) : <span aria-label={BAND[b].name}>{BAND[b].mark}</span>}</Link></td>; })}</tr>; })}</tbody></table></div></Section></>}</div>;
}
