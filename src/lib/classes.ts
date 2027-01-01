import 'server-only';
import type { Tx } from './db';
import { has, isWide, type CollegeSession } from './auth';
import { streamSubjects } from '@/engine/eligibility';
import type { Path } from '@/engine/path';
import { average } from '@/engine/scoring';
import type { Cause } from '@/engine/mastery';
type R = Record<string, any>; // eslint-disable-line
export type Need = { chapter: string; name: string; subject: string; mean: number; low: number; of: number; cause: Cause | null };
/** Chapters where many students are below Steady. Shared by the chapters page, home pages and dashboards. */
export function needs(rows: R[], name: Map<string, string>): Need[] {
  return [...Map.groupBy(rows.filter((r) => r.score != null), (r) => r.chapter_id as string)].filter(([, l]) => l.length >= 5).map(([c, l]) => {
    const low = l.filter((r) => r.band === 'weak' || r.band === 'needs');
    const causes = [...Map.groupBy(low.filter((r) => r.cause_override ?? r.cause), (r) => (r.cause_override ?? r.cause) as Cause)].sort((a, b) => b[1].length - a[1].length)[0];
    return { chapter: c, name: name.get(c) ?? c, subject: l[0].subject_code as string, mean: average(l.map((r) => r.score))!, low: low.length, of: l.length, cause: causes && causes[1].length >= 3 ? causes[0] : null };
  }).sort((a, b) => b.low / b.of - a.low / a.of || a.mean - b.mean);
}
/** Students whose weakness in a chapter has the same likely cause. */
export function groups(rows: R[], name: Map<string, string>) {
  return [...Map.groupBy(rows.filter((r) => (r.band === 'weak' || r.band === 'needs') && (r.cause_override ?? r.cause)), (r) => `${r.chapter_id}|${r.cause_override ?? r.cause}`)].filter(([, l]) => l.length >= 3).map(([k, l]) => { const [chapter, cause] = k.split('|'); return { chapter, name: name.get(chapter) ?? chapter, subject: l[0].subject_code as string, cause: cause as Cause, students: l.map((r) => r.student_id as string) }; }).sort((a, b) => b.students.length - a.students.length);
}
/** Goal check for one student: whole range counts, not just its middle. */
export function track(low: number | null, high: number | null, goal: number | null): 'on' | 'close' | 'support' | 'nogoal' | 'nodata' {
  if (low == null || high == null) return 'nodata';
  if (goal == null) return 'nogoal';
  return (low + high) / 2 >= goal ? 'on' : high >= goal ? 'close' : 'support';
}
export const TRACK = { on: 'On track', close: 'Close', support: 'Needs support', nogoal: 'No goal set', nodata: 'Not enough data' } as const;
/** First three tests against the latest three for a set of (date, average) rows. */
export function improvement(v: { avg: number }[]) { if (v.length < 4) return null; const k = Math.min(3, Math.floor(v.length / 2)); return average(v.slice(-k).map((x) => x.avg))! - average(v.slice(0, k).map((x) => x.avg))!; }
export const chapterNames = async (tx: Tx) => new Map((await tx`select id, name from chapters`).map((c) => [c.id as string, c.name as string]));
export async function currentPredictions(tx: Tx) {
  return tx`select distinct on (p.student_id, p.exam_code) p.student_id, p.exam_code, p.low, p.high, p.max_score, t.goal_score, t.is_primary, s.section_id from predictions p join students s on s.id = p.student_id and s.active join student_targets t on t.student_id = p.student_id and t.exam_code = p.exam_code order by p.student_id, p.exam_code, p.made_on desc`;
}
/** Chapter score per student (percent of marks, 0 for a blank) in the tests before a date or in one retest. */
export async function chapterScores(tx: Tx, s: CollegeSession, chapter: string, when: { before: string } | { test: string }) {
  const cond = 'test' in when ? tx`t.id = ${when.test}` : tx`t.held_on <= ${when.before}`;
  const { scoreAnswer } = await import('@/engine/scoring'); const { toQuestion } = await import('./recompute');
  const qs = await tx`select q.*, r.student_id, r.answers from questions q join tests t on t.id = q.test_id join responses r on r.test_id = q.test_id and r.subject_code = q.subject_code where q.chapter_id = ${chapter} and not t.is_template and ${cond}`;
  const parts = await tx`select m.student_id, m.marks, p.max_marks from test_parts p join part_marks m on m.part_id = p.id join tests t on t.id = p.test_id where p.chapter_id = ${chapter} and p.component = 'theory' and ${cond}`;
  const sum = new Map<string, { got: number; of: number }>();
  const add = (id: string, got: number, of: number) => { const x = sum.get(id) ?? { got: 0, of: 0 }; x.got += got; x.of += of; sum.set(id, x); };
  for (const q of qs) { const o = scoreAnswer(toQuestion(q), q.answers[q.no]); if (o.max) add(q.student_id, o.outcome === 'correct' || o.outcome === 'bonus' ? o.max : 0, o.max); }
  for (const p of parts) add(p.student_id, p.marks, p.max_marks);
  return new Map([...sum].map(([k, v]) => [k, (100 * v.got) / v.of]));
}

export type Member = { id: string; name: string; roll_no: string; section: string; path: Path; reason: string; previous: Path | null; since: string; work: { id: string; name: string; band: string }[] };
/** Students by path, overall or in one subject. Row-level security and the joins keep it to the students this person looks after. */
export async function pathGroups(tx: Tx, s: CollegeSession, want: { subject?: string; section?: string }) {
  const wide = isWide(s), mentor = has(s, 'mentor');
  const teaches = (await tx`select distinct subject_code from teaching_assignments where user_id = ${s.userId} order by 1`).map((r) => r.subject_code as string);
  const subjects = wide || mentor ? ['ALL', 'PHY', 'CHE', 'MAT', 'BIO', 'CSC'] : teaches;
  const subject = subjects.includes(want.subject ?? '') ? want.subject! : subjects[0];
  const sections = await tx`select distinct c.id, c.name from sections c join students s on s.section_id = c.id order by c.name`;
  if (!subject) return { subject: null, subjects, sections, members: [] as Member[], common: () => [] as { id: string; name: string; students: string[] }[] };
  const mine = wide ? tx`` : tx`and (s.id in (select app.mentored()) ${subject === 'ALL' ? tx`` : tx`or exists (select from teaching_assignments a where a.user_id = ${s.userId} and a.section_id = s.section_id and a.subject_code = ${subject})`})`;
  const rows = (await tx`select s.id, s.name, s.roll_no, s.extra_biology, c.name as section, c.stream, coalesce(p.path, 'start') as path, p.reason, p.previous, p.since from students s join sections c on c.id = s.section_id left join student_paths p on p.student_id = s.id and p.subject_code = ${subject} where s.active ${want.section ? tx`and s.section_id::text = ${want.section}` : tx``} ${mine} order by c.name, s.roll_no`).filter((r) => subject === 'ALL' || streamSubjects(r.stream, r.extra_biology).includes(subject));
  // What to work on: the lowest chapters, in the subjects that need care when working towards a pass
  const low = rows.length ? await tx`select m.student_id, m.chapter_id, m.band, c.name, coalesce(p.path, 'start') as path from mastery m join chapters c on c.id = m.chapter_id left join student_paths p on p.student_id = m.student_id and p.subject_code = m.subject_code where m.student_id in ${tx(rows.map((r) => r.id as string))} and m.score is not null and (m.band <> 'strong' or m.score < 85) ${subject === 'ALL' ? tx`` : tx`and m.subject_code = ${subject}`} order by m.score` : [];
  const by = Map.groupBy(low, (m) => m.student_id as string);
  const members: Member[] = rows.map((r) => { const l = by.get(r.id) ?? [], care = l.filter((m) => m.path === 'pass'); return { id: r.id, name: r.name, roll_no: r.roll_no, section: r.section, path: r.path, reason: r.reason ?? 'No results yet', previous: r.previous, since: r.since, work: (r.path === 'pass' && care.length ? care : l).slice(0, 2).map((m) => ({ id: m.chapter_id, name: m.name, band: m.band })) }; });
  /** Chapters that at least 3 students of a group should work on. */
  const common = (path: Path) => { const ids = new Set(members.filter((m) => m.path === path).map((m) => m.id)); return [...Map.groupBy(low.filter((m) => ids.has(m.student_id) && (path === 'top' ? m.band !== 'strong' : m.band === 'weak' || m.band === 'needs')), (m) => m.chapter_id as string)].map(([id, l]) => ({ id, name: l[0].name as string, students: l.map((m) => m.student_id as string) })).filter((x) => x.students.length >= 3).sort((a, b) => b.students.length - a.students.length).slice(0, 3); };
  return { subject, subjects, sections, members, common };
}
