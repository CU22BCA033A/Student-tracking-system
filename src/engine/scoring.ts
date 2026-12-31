import type { Question } from './types';

export type Outcome = 'correct' | 'wrong' | 'blank' | 'bonus' | 'excluded';
export const isBlank = (a: string | null | undefined) => a == null || a.trim() === '' || a.trim() === '-';

/** Outcome and marks for one answer. A question with no key yet, or removed, does not count at all. */
export function scoreAnswer(q: Question, answer: string | null | undefined): { outcome: Outcome; marks: number; max: number } {
  if (q.status === 'removed') return { outcome: 'excluded', marks: 0, max: 0 };
  if (q.status === 'bonus') return { outcome: 'bonus', marks: q.marks, max: q.marks };
  if (!q.correct.length) return { outcome: 'excluded', marks: 0, max: 0 };
  if (isBlank(answer)) return { outcome: 'blank', marks: 0, max: q.marks };
  const a = answer!.trim().toUpperCase();
  const right = q.kind === 'num'
    ? Number.isFinite(Number(a)) && q.correct.some((c) => Number(c) === Number(a))
    : q.correct.some((c) => c.trim().toUpperCase() === a);
  return right ? { outcome: 'correct', marks: q.marks, max: q.marks } : { outcome: 'wrong', marks: -q.negative, max: q.marks };
}

export type SheetScore = {
  marks: number; max: number; correct: number; wrong: number; blank: number; attempted: number;
  accuracy: number | null; pct: number | null; lostNegative: number; lostBlank: number; lostWrong: number;
};
export function scoreSheet(questions: Question[], answers: Record<string, string>): SheetScore {
  const s = { marks: 0, max: 0, correct: 0, wrong: 0, blank: 0, lostNegative: 0, lostBlank: 0, lostWrong: 0 };
  for (const q of questions) {
    const r = scoreAnswer(q, answers[q.no]);
    s.marks += r.marks; s.max += r.max;
    if (r.outcome === 'correct') s.correct++;
    if (r.outcome === 'wrong') { s.wrong++; s.lostNegative += q.negative; s.lostWrong += q.marks; }
    if (r.outcome === 'blank') { s.blank++; s.lostBlank += q.marks; }
  }
  const attempted = s.correct + s.wrong;
  return { ...s, attempted, accuracy: attempted ? s.correct / attempted : null, pct: s.max ? (100 * s.marks) / s.max : null };
}

/** Mean of present students only. null means "no data", never zero. */
export function average(values: (number | null | undefined)[]): number | null {
  const v = values.filter((x): x is number => x != null && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
/** Rank 1 = highest; equal scores share a rank. Percentile = share of the group at or below this score. */
export function rankIn(score: number, group: number[]) {
  return { rank: 1 + group.filter((g) => g > score).length, percentile: group.length ? (100 * group.filter((g) => g <= score).length) / group.length : null, of: group.length };
}
