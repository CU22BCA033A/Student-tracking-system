import 'server-only';
import type { Tx } from './db';
import type { CollegeSession } from './auth';
import { average, scoreAnswer } from '@/engine/scoring';
import { interpolateRank, expectedNoPenalty, expectedPerQuestion } from '@/engine/predict';
import { studyNext, type Priority } from '@/engine/priority';
import { targetFor, topicGaps, type Path, type TopicAnswer } from '@/engine/path';
import { streamSubjects } from '@/engine/eligibility';
import type { Cause } from '@/engine/mastery';
import type { Band, Confidence } from '@/engine/types';
import { toQuestion, type PredictionDetail } from './recompute';

type R = Record<string, any>; // eslint-disable-line
export type Chapter = { id: string; name: string; subject: string; classYear: number; unit: string; weight: number; band: Band; score: number | null; confidence: Confidence; questions: number; tests: number; accuracy: number | null; attemptRate: number | null; cause: Cause | null; causeEvidence: string | null; corrected: boolean };
export type Point = { id: string; name: string; date: string; exam: string; absent: boolean; pct: Record<string, number>; avg: Record<string, number>; complete: boolean };
export type Pred = { exam: string; year: number; low: number | null; high: number | null; max: number; confidence: Confidence; goal: number | null; detail: PredictionDetail; rank: { from: number; to: number; year: number; kind: string; verified: boolean; source: string } | null };
export type PathRow = { subject_code: string; path: Path; reason: string; now: number | null; need: number | null; max: number | null; previous: Path | null; since: string };
export type Gap = { topic: string; name: string; chapter: string; chapterName: string; subject: string; seen: number; right: number; missed: number };
export type Material = { id: string; chapter_id: string; topic_id: string | null; level: 'basics' | 'practice' | 'challenge'; title: string; body: string | null; url: string | null };
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/** What to do about each likely cause. Reviewed wording: advice, never blame. */
export const ADVICE: Record<Cause, string> = {
  concept: 'Learn the basics again from the textbook, then solve 15 easy questions.', application: 'The basics are fine. Practise medium and hard questions.',
  careless: 'Slow down on easy questions and check each answer once.', overguess: 'Answer only when you can rule out at least one or two options.',
  underattempt: 'Attempt more questions here: most of the ones tried are right.', forgetting: 'Revise the notes and solve one short set to bring it back.',
};

/** Everything the profile, reports and parent view need. Row-level security limits it to what the reader may see. */
export async function loadStudent(tx: Tx, s: CollegeSession, id: string, wanted?: string, releasedOnly = false) {
  const [st] = await tx`select s.*, c.name as section, c.stream, c.class_year from students s join sections c on c.id = s.section_id where s.id = ${id}`;
  if (!st) return null;
  const [exams, targets, predRows, mastery, chapterRows, prereq, weights, patterns, entries, results, avgs, responses, questions, ranks, dates, flags, interventions, notes, teach, pathRows, topicRows, materials] = await Promise.all([
    tx`select * from exams order by sort`, tx`select * from student_targets where student_id = ${id}`,
    tx`select distinct on (exam_code) * from predictions where student_id = ${id} order by exam_code, made_on desc`,
    tx`select * from mastery where student_id = ${id}`, tx`select * from chapters order by subject_code, seq`, tx`select * from chapter_prerequisites`,
    tx`select * from chapter_weightages`, tx`select * from exam_patterns order by year`,
    tx`select t.id, t.name, t.held_on, t.exam_code, t.kind, t.level, e.status from tests t join test_entries e on e.test_id = t.id and e.student_id = ${id} where not t.is_template ${releasedOnly ? tx`and t.released` : tx``} order by t.held_on, t.created_at`,
    tx`select * from results where student_id = ${id}`, tx`select * from cohort_stats where section_id = ${st.section_id}`,
    tx`select * from responses where student_id = ${id}`, tx`select q.* from questions q join responses r on r.test_id = q.test_id and r.subject_code = q.subject_code and r.student_id = ${id}`,
    tx`select * from score_rank_reference order by year desc, college_id nulls last`, tx`select * from calendar_events where day >= ${today()} order by day`,
    tx`select * from support_flags where student_id = ${id}`,
    tx`select i.*, c.name as chapter from interventions i join intervention_students x on x.intervention_id = i.id join chapters c on c.id = i.chapter_id where x.student_id = ${id} order by i.created_at desc`,
    tx`select n.*, u.name as author from mentor_notes n left join users u on u.id = n.author_id where n.student_id = ${id} order by n.created_at desc`,
    tx`select distinct subject_code from teaching_assignments where user_id = ${s.userId} and section_id = ${st.section_id}`,
    tx`select * from student_paths where student_id = ${id}`, tx`select id, name, chapter_id from topics`,
    tx`select id, chapter_id, topic_id, level, title, body, url from study_materials order by created_at`,
  ]);
  const own = st.user_id === s.userId;
  const subjects = streamSubjects(st.stream, st.extra_biology);
  // A lecturer who is not also a mentor, admin or principal sees only the subjects they teach
  const full = s.roles.some((r) => ['admin', 'principal', 'student', 'parent'].includes(r)) || predRows.length > 0;
  const visible = full ? subjects : subjects.filter((c) => teach.some((t) => t.subject_code === c));

  const paths = new Map(pathRows.map((p) => [p.subject_code as string, p as unknown as PathRow]));
  const pathOf = (sub: string): Path => paths.get(sub)?.path ?? 'start';
  const points: Point[] = entries.map((t) => {
    const rs = results.filter((r) => r.test_id === t.id), pct: Record<string, number> = {}, avg: Record<string, number> = {};
    for (const r of rs) pct[r.subject_code] = (100 * r.marks) / r.max_marks;
    const av = avgs.filter((a) => a.test_id === t.id);
    for (const a of av) avg[a.subject_code] = a.avg_pct;
    const complete = full && rs.length > 0;
    if (complete) pct.ALL = (100 * rs.reduce((a, r) => a + r.marks, 0)) / rs.reduce((a, r) => a + r.max_marks, 0);
    return { id: t.id, name: t.name, date: t.held_on, exam: t.exam_code, absent: t.status === 'absent', pct, avg, complete };
  });

  const preds: Pred[] = targets.map((t) => {
    const p = predRows.find((x) => x.exam_code === t.exam_code);
    if (!p) return null;
    const ref = ranks.filter((r) => r.exam_code === t.exam_code), first = ref[0];
    const set = first ? ref.filter((r) => r.year === first.year && r.kind === first.kind && r.college_id === first.college_id).map((r) => ({ score: r.score as number, value: r.value as number })) : [];
    const a = p.high != null ? interpolateRank(p.high, set) : null, b = p.low != null ? interpolateRank(p.low, set) : null;
    return { exam: t.exam_code, year: t.exam_year, low: p.low, high: p.high, max: p.max_score, confidence: p.confidence, goal: t.goal_score, detail: p.detail, rank: a != null && b != null ? { from: a, to: b, year: first.year, kind: first.kind, verified: first.verified, source: first.source } : null } as Pred;
  }).filter((x): x is Pred => !!x).sort((a, b) => Number(!!targets.find((t) => t.exam_code === b.exam)?.is_primary) - Number(!!targets.find((t) => t.exam_code === a.exam)?.is_primary));
  const primary = targets.find((t) => t.is_primary)?.exam_code ?? targets[0]?.exam_code ?? 'BOARD';
  const exam = exams.find((e) => e.code === wanted && targets.some((t) => t.exam_code === wanted)) ?? exams.find((e) => e.code === primary)!;
  const year = targets.find((t) => t.exam_code === exam.code)?.exam_year ?? Number(today().slice(0, 4));
  const pattern = patterns.filter((p) => p.exam_code === exam.code && p.year <= year).at(-1) ?? patterns.find((p) => p.exam_code === exam.code)!;
  const rule = (sub: string) => { const x = pattern.sections.filter((r: R) => r.subject === sub); return { count: exam.code === 'BOARD' ? 0 : x.reduce((a: number, r: R) => a + r.count, 0), marks: x[0]?.marks ?? 1, negative: x[0]?.negative ?? 0 }; };
  const weighted = (sub: string) => chapterRows.some((c) => c.subject_code === sub && weights.some((w) => w.exam_code === exam.code && w.chapter_id === c.id));
  const M = new Map(mastery.map((m) => [m.chapter_id as string, m]));
  // For the board, a chapter's weight is its share of the theory marks; for the others, expected questions
  const inExam = chapterRows.filter((c) => visible.includes(c.subject_code) && c.exams.includes(exam.code));
  const chapters: Chapter[] = inExam.map((c) => {
    const m = M.get(c.id), peers = inExam.filter((x) => x.subject_code === c.subject_code);
    const total = exam.code === 'BOARD' ? pattern.sections.find((r: R) => r.subject === c.subject_code)?.marks ?? 70 : rule(c.subject_code).count;
    const w = weighted(c.subject_code) ? Number(weights.find((x) => x.exam_code === exam.code && x.chapter_id === c.id)?.questions ?? 0) : null;
    const sum = w == null ? 0 : peers.reduce((a, x) => a + Number(weights.find((y) => y.exam_code === exam.code && y.chapter_id === x.id)?.questions ?? 0), 0);
    return { id: c.id, name: c.name, subject: c.subject_code, classYear: c.class_year, unit: c.unit, weight: w == null || !sum ? total / peers.length : (total * w) / sum, band: (m?.band ?? 'untested') as Band, score: m?.score ?? null, confidence: (m?.confidence ?? 'none') as Confidence, questions: m?.questions ?? 0, tests: m?.tests ?? 0, accuracy: m?.accuracy ?? null, attemptRate: m?.attempt_rate ?? null, cause: (m?.cause_override ?? m?.cause ?? null) as Cause | null, causeEvidence: m?.cause_override ? 'Set by a lecturer' : m?.cause_evidence ?? null, corrected: !!m?.cause_override };
  });
  const weightsVerified = visible.filter((v) => exam.subjects.includes(v)).every(weighted);
  const examDay = dates.find((d) => d.exam_code === exam.code)?.day as string | undefined;
  const daysLeft = examDay ? daysBetween(today(), examDay) : null;
  const marksOf = (sub: string) => exam.code === 'BOARD' ? { marks: 1, negative: 0 } : rule(sub);
  const next: Priority[] = studyNext(chapters.map((c) => ({ id: c.id, name: c.name, subject: c.subject, expectedQuestions: c.weight, accuracy: c.score == null ? null : c.score / 100, target: targetFor(pathOf(c.subject), c.score == null ? null : c.score / 100, s.college.settings.targetAccuracy), attemptRate: c.attemptRate, ...marksOf(c.subject), cause: c.cause, requires: prereq.filter((p) => p.chapter_id === c.id).map((p) => p.requires_id as string) })), exam.short_name, daysLeft, s.college.settings, weightsVerified)
    .map((p) => ({ ...p, reason: (exam.code === 'BOARD' ? p.reason.replace(/about (\d+) questions?/, 'about $1 marks').replace('less than 1 question', 'less than 1 mark') : p.reason).replace(/your accuracy/, own ? 'your accuracy' : 'accuracy') }));

  // While working towards a pass, the subjects that need it come first
  if (paths.get('ALL')?.path === 'pass') next.sort((a, b) => Number(pathOf(b.subject) === 'pass') - Number(pathOf(a.subject) === 'pass'));
  const shown = new Set(entries.map((t) => t.id));
  const byKey = new Map<string, R[]>();
  for (const q of questions) { const k = `${q.test_id}|${q.subject_code}`; (byKey.get(k) ?? byKey.set(k, []).get(k)!).push(q); }
  const level: Record<string, { n: number; correct: number }> = { easy: { n: 0, correct: 0 }, medium: { n: 0, correct: 0 }, hard: { n: 0, correct: 0 } };
  const heldOn = new Map(entries.map((t) => [t.id as string, t.held_on as string])), topicAnswers: TopicAnswer[] = [], slips = { n: 0, marks: 0 };
  for (const r of responses) for (const q of byKey.get(`${r.test_id}|${r.subject_code}`) ?? []) {
    const { outcome: o } = scoreAnswer(toQuestion(q), r.answers[q.no]);
    const missed = o === 'wrong' ? q.marks + q.negative : o === 'blank' ? q.marks : 0;
    if (q.topic_id && heldOn.has(r.test_id) && (missed || o === 'correct')) topicAnswers.push({ topic: q.topic_id, date: heldOn.get(r.test_id)!, correct: !missed, missed });
    if (q.difficulty === 'easy' && o === 'wrong' && heldOn.has(r.test_id)) { slips.n++; slips.marks += missed; }
    if (q.difficulty && (o === 'correct' || o === 'wrong')) { level[q.difficulty].n++; if (o === 'correct') level[q.difficulty].correct++; }
  }
  const sheets = results.filter((r) => r.correct != null && shown.has(r.test_id));
  const lost = { wrong: 0, negative: 0, blank: 0, max: 0, tests: new Set(sheets.map((r) => r.test_id)).size };
  for (const r of sheets) { lost.wrong += r.lost_wrong; lost.negative += r.lost_negative; lost.blank += r.lost_blank; lost.max += r.max_marks; }
  const kcet = new Set(entries.filter((t) => t.exam_code === 'KCET').map((t) => t.id));
  const kcetBlanks = sheets.filter((r) => kcet.has(r.test_id)).reduce((a, r) => a + r.blank, 0);
  const balance = visible.map((sub) => {
    const mine = points.filter((p) => p.pct[sub] != null);
    return { subject: sub, pct: average(mine.slice(-5).map((p) => p.pct[sub])), avg: average(mine.slice(-5).map((p) => p.avg[sub])), n: Math.min(5, mine.length) };
  });
  const T = new Map(topicRows.map((t) => [t.id as string, t])), C = new Map(chapterRows.map((c) => [c.id as string, c]));
  const gaps: Gap[] = topicGaps(topicAnswers, (t) => pathOf(C.get(T.get(t)!.chapter_id)!.subject_code)).flatMap((g) => { const t = T.get(g.topic)!, c = C.get(t.chapter_id)!; return visible.includes(c.subject_code) ? [{ ...g, name: t.name, chapter: c.id, chapterName: c.name, subject: c.subject_code }] : []; });
  return { paths, pathOf, gaps, slips, materials: materials as unknown as Material[], st, own, full, visible, exams, targets, preds, exam, year, pattern, chapters, weightsVerified, examDay, daysLeft, next, points, level, lost, kcetBlanks, balance, flags: (flags[0]?.reasons ?? []) as { kind: string; text: string }[], interventions, notes, dates, marksOf };
}
export type StudentView = NonNullable<Awaited<ReturnType<typeof loadStudent>>>;

/** "Physics is up 8 points since August": last three results against the first three. */
export function change(points: Point[], key: string) {
  const v = points.filter((p) => p.pct[key] != null);
  if (v.length < 4) return null;
  const k = Math.min(3, Math.floor(v.length / 2));
  return { by: average(v.slice(-k).map((p) => p.pct[key]))! - average(v.slice(0, k).map((p) => p.pct[key]))!, since: v[0].date, n: k };
}
/** How a goal splits across subjects: each takes a share of the gap in line with the marks still open to it. */
export function goalSplit(p: Pred) {
  const mid = p.detail.mid;
  if (p.goal == null || mid == null || !p.detail.perSubject.length) return null;
  const rows = p.detail.perSubject, sum = rows.reduce((a, r) => a + r.mid, 0), open = rows.reduce((a, r) => a + r.max - r.mid, 0), gap = p.goal - sum;
  if (gap <= 0 || open <= 0) return null;
  return rows.map((r) => ({ subject: r.subject, now: r.mid, need: Math.min(r.max, r.mid + (gap * (r.max - r.mid)) / open), max: r.max }));
}
export const gainAt = (c: { weight: number; attemptRate: number | null }, accuracy: number, m: { marks: number; negative: number }, attempt = c.attemptRate ?? 1) =>
  c.weight * (m.negative ? expectedPerQuestion(attempt, accuracy, m.marks, m.negative) : expectedNoPenalty(attempt, accuracy, m.marks));
export const plusDays = (day: string, n: number) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
