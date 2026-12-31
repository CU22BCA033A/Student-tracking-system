import 'server-only';
import Link from 'next/link';
import type { Tx } from './db';
import { isWide, has, type CollegeSession } from './auth';
import { chapterNames, currentPredictions, improvement, needs, track, TRACK } from './classes';
import { average } from '@/engine/scoring';
import { Distribution, Lines } from '@/components/charts';
import { Bar } from '@/components/profile';
import { BAND, BandTag, cause, day, EXAM, How, round, SUBJECT } from '@/components/ui';
import type { Widget } from './widgets';
import type { Band } from '@/engine/types';
import { today } from './student';

const none = (t = 'Nothing to show for this choice yet.') => <p className="text-soft">{t}</p>;
/** Averages by test date, combined over sections in proportion to students. */
export async function averages(tx: Tx, w: Pick<Widget, 'section' | 'subject' | 'exam' | 'from' | 'to'>) {
  return tx`select t.id, t.name, t.held_on, c.section_id, s.name as section, c.subject_code, c.n, c.avg_pct from cohort_stats c join tests t on t.id = c.test_id join sections s on s.id = c.section_id where c.subject_code = ${w.subject || 'ALL'} ${w.section ? tx`and c.section_id::text = ${w.section}` : tx``} ${w.exam ? tx`and t.exam_code = ${w.exam}` : tx``} ${w.from ? tx`and t.held_on >= ${w.from}` : tx``} ${w.to ? tx`and t.held_on <= ${w.to}` : tx``} order by t.held_on, t.created_at`;
}
export async function renderWidget(tx: Tx, s: CollegeSession, w: Widget): Promise<{ title: string; body: React.ReactNode }> {
  // A lecturer sees their own subject by default; whole-test averages cover subjects they do not teach
  if (!w.subject && !isWide(s) && !has(s, 'mentor') && ['trend', 'compare', 'spread'].includes(w.type)) w = { ...w, subject: (await tx`select subject_code from teaching_assignments where user_id = ${s.userId} order by 1 limit 1`)[0]?.subject_code ?? '' };
  const sub = w.subject ? SUBJECT[w.subject]?.name ?? '' : 'All subjects';
  if (w.type === 'trend') {
    const rows = await averages(tx, w), data = [...Map.groupBy(rows, (r) => r.id as string)].map(([, l]) => ({ date: l[0].held_on as string, name: l[0].name as string, avg: l.reduce((a, r) => a + r.avg_pct * r.n, 0) / l.reduce((a, r) => a + r.n, 0) })), ch = improvement(data);
    return { title: ch == null ? `${sub}: average over time` : Math.abs(ch) < 3 ? `${sub}: average is steady` : `${sub}: average is ${ch > 0 ? 'up' : 'down'} ${round(Math.abs(ch))} points`, body: data.length ? <Lines rows={data} series={[{ key: 'avg', name: sub, color: w.subject ? SUBJECT[w.subject].color : 'var(--teal-ink)' }]} /> : none() };
  }
  if (w.type === 'compare') {
    const rows = await averages(tx, { ...w, section: '' }), secs = [...Map.groupBy(rows, (r) => r.section as string)].map(([name, l]) => ({ name, avg: average(l.slice(-3).map((r) => r.avg_pct))!, ch: improvement(l.map((r) => ({ avg: r.avg_pct }))) })).sort((a, b) => (b.ch ?? -99) - (a.ch ?? -99)), best = secs[0];
    return { title: best?.ch != null && best.ch >= 3 ? `${best.name} has improved most (${sub.toLowerCase()})` : `Sections: ${sub.toLowerCase()}`, body: secs.length ? <><table className="table"><thead><tr><th>Section</th><th className="num">Change this year</th><th className="num">Last 3 tests</th><th className="w-1/3" /></tr></thead><tbody>{secs.map((x) => <tr key={x.name}><td className="whitespace-nowrap">{x.name}</td><td className="num"><strong>{x.ch == null ? 'Too few tests' : `${x.ch >= 0 ? '+' : ''}${round(x.ch)}`}</strong></td><td className="num">{round(x.avg)}%</td><td><Bar value={x.avg} label={`${round(x.avg)}%`} /></td></tr>)}</tbody></table><p className="hint mt-2">Listed by improvement, because sections start from different levels.</p></> : none() };
  }
  if (w.type === 'weakest') {
    const rows = await tx`select m.* from mastery m join students s on s.id = m.student_id and s.active join chapters c on c.id = m.chapter_id where true ${w.section ? tx`and s.section_id::text = ${w.section}` : tx``} ${w.subject ? tx`and m.subject_code = ${w.subject}` : tx``} ${w.exam ? tx`and ${w.exam} = any(c.exams)` : tx``}`, l = needs(rows, await chapterNames(tx)).filter((n) => n.low).slice(0, 4 + 4 * w.h);
    return { title: l.length ? `Weakest: ${l[0].name}` : 'Weakest chapters', body: l.length ? <><ol>{l.map((n) => <li key={n.chapter} className="border-t border-line py-1.5"><span className="flex justify-between gap-3"><span>{n.name} <span className="hint">{SUBJECT[n.subject].name}</span></span><span className="whitespace-nowrap">{n.low} of {n.of}</span></span>{n.cause && <span className="hint">Often: {cause(n.cause)!.toLowerCase()}</span>}</li>)}</ol><p className="hint mt-2">Students below Steady. <How id="reteach" /></p></> : none() };
  }
  if (w.type === 'chapter') {
    if (!w.chapter) return { title: 'One chapter', body: none('Choose a chapter in this widget’s settings.') };
    const [c] = await tx`select name from chapters where id = ${w.chapter}`, rows = await tx`select m.band, count(*) as n from mastery m join students s on s.id = m.student_id and s.active where m.chapter_id = ${w.chapter} ${w.section ? tx`and s.section_id::text = ${w.section}` : tx``} group by 1`, total = rows.reduce((a, r) => a + r.n, 0);
    return { title: c?.name ?? 'Chapter', body: total ? <ul className="grid gap-2">{(Object.keys(BAND) as Band[]).map((b) => { const n = rows.find((r) => r.band === b)?.n ?? 0; return n > 0 && <li key={b} className="grid grid-cols-[9rem_1fr_2rem] items-center gap-2"><BandTag band={b} /><Bar value={(100 * n) / total} label={`${n} students`} /><span className="text-right">{n}</span></li>; })}</ul> : none() };
  }
  if (w.type === 'track') {
    const l = (await currentPredictions(tx)).filter((p) => !w.section || p.section_id === w.section);
    if (!l.length) return { title: 'Students against their goals', body: none(isWide(s) || has(s, 'mentor') ? undefined : 'Predictions use every subject, so only mentors, the principal and the admin see them.') };
    const exams = Object.keys(EXAM).filter((e) => (!w.exam || e === w.exam) && l.some((p) => p.exam_code === e)), keys = ['on', 'close', 'support', 'nogoal', 'nodata'] as const;
    return { title: 'Students against their goals', body: <><div className="scroll" tabIndex={0}><table className="table"><thead><tr><th>Exam</th>{keys.map((k) => <th key={k} className="num">{TRACK[k]}</th>)}</tr></thead><tbody>{exams.map((e) => { const t = l.filter((p) => p.exam_code === e).map((p) => track(p.low, p.high, p.goal_score)); return <tr key={e}><td className="whitespace-nowrap">{EXAM[e]}</td>{keys.map((k) => <td key={k} className="num">{t.filter((x) => x === k).length || '–'}</td>)}</tr>; })}</tbody></table></div><p className="hint mt-2"><How id="track" /></p></> };
  }
  if (w.type === 'support') {
    const l = await tx`select f.*, s.name, c.name as section from support_flags f join students s on s.id = f.student_id and s.active join sections c on c.id = s.section_id where true ${w.section ? tx`and s.section_id::text = ${w.section}` : tx``} order by f.score desc`;
    return { title: l.length ? `${l.length} students could use support` : 'No students are flagged', body: l.length ? <><ul>{l.slice(0, 4 + 3 * w.h).map((f) => <li key={f.student_id} className="border-t border-line py-1.5"><Link href={`/students/${f.student_id}`}>{f.name}</Link> <span className="hint">{f.section}</span><br /><span className="text-sm text-soft">{f.reasons[0].text}{f.reasons.length > 1 && ` (+${f.reasons.length - 1})`}</span></li>)}</ul><p className="mt-2"><Link href="/support">See everyone and why</Link></p></> : none('Nothing needs attention in this choice.') };
  }
  if (w.type === 'tests') {
    const l = await tx`select t.id, t.name, t.held_on, (select count(*) from test_entries e where e.test_id = t.id) as n, (select sum(c.avg_pct * c.n) / nullif(sum(c.n), 0) from cohort_stats c where c.test_id = t.id and c.subject_code = ${w.subject || 'ALL'} ${w.section ? tx`and c.section_id::text = ${w.section}` : tx``}) as avg from tests t where not t.is_template ${w.exam ? tx`and t.exam_code = ${w.exam}` : tx``} ${w.section ? tx`and exists (select from test_sections x where x.test_id = t.id and x.section_id::text = ${w.section})` : tx``} order by t.held_on desc limit ${3 + 4 * w.h}`;
    return { title: 'Recent tests', body: l.length ? <ul>{l.map((t) => <li key={t.id} className="flex justify-between gap-3 border-t border-line py-1.5"><span><Link href={`/tests/${t.id}`}>{t.name}</Link> <span className="hint">{day(t.held_on)}</span></span><span className="whitespace-nowrap">{t.avg == null ? 'No marks' : `${round(t.avg)}%`}</span></li>)}</ul> : none() };
  }
  if (w.type === 'spread') {
    const l = await tx`select t.name, r.student_id, 100 * sum(r.marks) / sum(r.max_marks) as pct from results r join students s on s.id = r.student_id join tests t on t.id = r.test_id where r.test_id = (select t2.id from tests t2 join results r2 on r2.test_id = t2.id join students s2 on s2.id = r2.student_id where true ${w.exam ? tx`and t2.exam_code = ${w.exam}` : tx``} ${w.subject ? tx`and r2.subject_code = ${w.subject}` : tx``} ${w.section ? tx`and s2.section_id::text = ${w.section}` : tx``} order by t2.held_on desc limit 1) ${w.subject ? tx`and r.subject_code = ${w.subject}` : tx``} ${w.section ? tx`and s.section_id::text = ${w.section}` : tx``} group by 1, 2`;
    const v = l.map((r) => r.pct as number);
    return { title: v.length ? `${l[0].name}: ${sub.toLowerCase()} average ${round(average(v))}%` : 'Spread of the latest test', body: v.length ? <Distribution values={v} average={average(v)!} /> : none() };
  }
  const l = await tx`select day, title from calendar_events where day >= ${today()} union all select held_on, name from tests where held_on >= ${today()} and not is_template order by 1 limit ${3 + 4 * w.h}`;
  return { title: 'Coming dates', body: l.length ? <ul>{l.map((e, i) => <li key={i} className="flex gap-4 border-t border-line py-1.5"><span className="w-16 shrink-0 font-semibold">{day(e.day)}</span>{e.title}</li>)}</ul> : none('No dates have been added.') };
}
