/**
 * Which kind of help suits a student now, worked out only from tests. It is decided for each
 * subject and overall, and changes by itself as new marks come in. Too little data is "start", never "pass".
 */
export type Path = 'start' | 'pass' | 'build' | 'top';
export const TOP_SHARE = 0.7, BASICS_SHARE = 0.3;
export type Part = { low: number; mid: number; max: number };
export type PathResult = { path: Path; reason: string; now: number | null; need: number | null; max: number | null };
export type Recent = { pct: number; n: number };
const r = Math.round;
/** Before a prediction is possible: the plain average of the latest tests, from two tests on. */
function early(x: Recent | null, what: string): PathResult {
  const none = { now: null, need: null, max: null };
  if (!x || x.n < 2) return { ...none, path: 'start', reason: 'Fewer than 2 tests so far, so no path is chosen yet' };
  const text = `Average of ${r(x.pct)}% in the last ${x.n} tests${what} (an early view)`;
  return x.pct < 100 * BASICS_SHARE ? { ...none, path: 'pass', reason: `${text}, so the basics come first` } : { ...none, path: x.pct >= 100 * TOP_SHARE ? 'top' : 'build', reason: text };
}

export function subjectPath(x: { examName: string; exam: Part | null; board: Part | null; need: number | null; passVerified: boolean; recent: Recent | null }): PathResult {
  const b = x.board, main = x.exam ?? b, name = x.exam ? x.examName : 'the board theory paper';
  if (b && x.need != null && b.low < x.need && b.mid < 1.35 * x.need)
    return { path: 'pass', now: r(b.mid), need: x.need, max: b.max, reason: `Board theory marks are estimated at about ${r(b.mid)} of ${b.max} and could be as low as ${r(b.low)}; ${x.need} are needed to pass${x.passVerified ? '' : ' (pass mark not verified)'}` };
  if (!main) return early(x.recent, '');
  const at = { now: r(main.mid), need: null, max: main.max }, share = main.mid / main.max, text = `About ${r(main.mid)} of ${main.max} marks expected in ${name}`;
  if (share < BASICS_SHARE) return { ...at, path: 'pass', reason: `${text}, which is under 30%, so the basics come first` };
  if (share >= TOP_SHARE) return { ...at, path: 'top', reason: `${text}, which is 70% or more` };
  return { ...at, path: 'build', reason: `${text}, which is between 30% and 70%` };
}
/** Strong overall stays "top" even when one extra subject needs care; that subject is then named. */
export function overallPath(examName: string, exam: Part | null, subjects: (PathResult & { name: string })[], recent: Recent | null): PathResult {
  const e = early(recent, ' over all subjects'), care = subjects.filter((s) => s.path === 'pass'), at = { now: exam ? r(exam.mid) : null, need: null, max: exam?.max ?? null };
  const names = care.map((s) => s.name).join(' and '), text = exam ? `About ${r(exam.mid)} of ${exam.max} marks expected in ${examName}` : '';
  if (exam && exam.mid / exam.max >= TOP_SHARE) return { ...at, path: 'top', reason: `${text}, which is 70% or more${care.length ? `. ${names} needs care first` : ''}` };
  if (!exam && e.path === 'top') return { ...e, reason: `${e.reason}${care.length ? `. ${names} needs care first` : ''}` };
  if (care.length) return { ...at, path: 'pass', reason: care.length === 1 ? `${names}: ${care[0].reason[0].toLowerCase()}${care[0].reason.slice(1)}` : `${names} need the basics first` };
  if (!exam) return e;
  return { ...at, path: 'build', reason: exam.mid / exam.max < BASICS_SHARE ? `${text}. No single subject is below the basic level` : `${text}, which is between 30% and 70%` };
}
/** The next realistic accuracy for a chapter: half right first, then the usual target, then 90% for strong students. */
export const targetFor = (path: Path, accuracy: number | null, usual: number) => path === 'top' ? Math.max(0.9, usual) : path === 'pass' && (accuracy ?? 0) < 0.5 ? Math.min(0.5, usual) : usual;

export type TopicAnswer = { topic: string; date: string; correct: boolean; missed: number };
export type TopicGap = { topic: string; seen: number; right: number; missed: number };
/** Topics still costing marks, from the latest 10 questions on each. One question is not enough to judge a topic. */
export function topicGaps(answers: TopicAnswer[], path: (topic: string) => Path): TopicGap[] {
  return [...Map.groupBy(answers, (a) => a.topic)].map(([topic, all]) => {
    const l = [...all].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
    return { topic, seen: l.length, right: l.filter((a) => a.correct).length, missed: l.reduce((n, a) => n + a.missed, 0) };
  }).filter((t) => t.seen >= 2 && t.right / t.seen < (path(t.topic) === 'top' ? 0.9 : 0.75)).sort((a, b) => b.missed - a.missed || a.right / a.seen - b.right / b.seen);
}
