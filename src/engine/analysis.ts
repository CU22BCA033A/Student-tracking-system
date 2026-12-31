import type { Question } from './types';
import { average, isBlank, scoreAnswer } from './scoring';

export type ItemStats = { question: Question; n: number; pctCorrect: number | null; pctBlank: number | null; topWrong: { option: string; pct: number } | null; discrimination: number | null; suspectKey: string | null };
/** sheets = present students only */
export function itemAnalysis(questions: Question[], sheets: { answers: Record<string, string>; total: number }[]): ItemStats[] {
  const ranked = [...sheets].sort((a, b) => b.total - a.total);
  const g = Math.max(1, Math.round(ranked.length * 0.27));
  const top = ranked.slice(0, g), bottom = ranked.slice(-g);
  return questions.map((q) => {
    const rate = (set: typeof sheets) => average(set.map((s) => { const o = scoreAnswer(q, s.answers[q.no]).outcome; return o === 'excluded' || o === 'bonus' ? null : o === 'correct' ? 1 : 0; }));
    const wrong = new Map<string, number>();
    for (const s of sheets) { const a = s.answers[q.no]; if (!isBlank(a) && scoreAnswer(q, a).outcome === 'wrong') { const k = a.trim().toUpperCase(); wrong.set(k, (wrong.get(k) ?? 0) + 1); } }
    const best = [...wrong].sort((a, b) => b[1] - a[1])[0];
    let suspectKey: string | null = null;
    if (g >= 4 && q.correct.length && q.status === 'normal') {
      const c = new Map<string, number>();
      for (const s of top) { const a = s.answers[q.no]; if (!isBlank(a) && scoreAnswer(q, a).outcome === 'wrong') { const k = a.trim().toUpperCase(); c.set(k, (c.get(k) ?? 0) + 1); } }
      const t = [...c].sort((a, b) => b[1] - a[1])[0];
      if (t && t[1] / g >= 0.6) suspectKey = t[0];
    }
    const pc = rate(sheets), hi = rate(top), lo = rate(bottom);
    return {
      question: q, n: sheets.length, pctCorrect: pc == null ? null : 100 * pc,
      pctBlank: sheets.length ? (100 * sheets.filter((s) => isBlank(s.answers[q.no])).length) / sheets.length : null,
      topWrong: best && sheets.length ? { option: best[0], pct: (100 * best[1]) / sheets.length } : null,
      discrimination: sheets.length >= 10 && hi != null && lo != null ? hi - lo : null, suspectKey,
    };
  });
}

/** Before/after for a supported group beside similar students who were not in it. */
export function interventionEffect(group: { before: number | null; after: number | null }[], others: { before: number | null; after: number | null }[]) {
  const full = (rows: typeof group) => rows.filter((r): r is { before: number; after: number } => r.before != null && r.after != null);
  const g = full(group);
  if (!g.length) return null;
  const lo = Math.min(...g.map((r) => r.before)) - 5, hi = Math.max(...g.map((r) => r.before)) + 5;
  const c = full(others).filter((r) => r.before >= lo && r.before <= hi);
  const stat = (r: typeof g) => ({ n: r.length, before: average(r.map((x) => x.before))!, after: average(r.map((x) => x.after))! });
  const a = stat(g), b = c.length >= 3 ? stat(c) : null;
  const change = a.after - a.before, otherChange = b ? b.after - b.before : null;
  const extra = otherChange == null ? null : change - otherChange;
  const weak = g.length < 8 || !b || b.n < 8;
  const verdict = extra == null ? 'There are not enough similar students to compare with, so this change alone does not show that the class worked.'
    : extra >= 5 ? `The group gained ${Math.round(extra)} points more than similar students who did not attend${weak ? ', but the groups are small, so treat this as an early sign' : ''}.`
    : extra <= -5 ? `The group gained less than similar students who did not attend${weak ? ', though the groups are small' : ''}. Consider a different approach.`
    : 'The group changed about as much as similar students who did not attend, so there is no clear effect yet.';
  return { group: a, others: b, change, otherChange, extra, weak, verdict };
}

export type TimeLabel = 'fastWrong' | 'slowCorrect' | 'blankTime';
/** Uses the class's own middle time for each question. */
export function timePattern(outcome: string, seconds: number | undefined, median: number | null): TimeLabel | null {
  if (seconds == null) return null;
  if (outcome === 'blank') return seconds >= 30 ? 'blankTime' : null;
  if (!median) return null;
  if (outcome === 'wrong' && seconds < 0.4 * median) return 'fastWrong';
  if (outcome === 'correct' && seconds > 2 * median) return 'slowCorrect';
  return null;
}
