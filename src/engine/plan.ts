import type { Cause } from './mastery';
import type { Path } from './path';
export type PlanChapter = { id: string; name: string; reason: string; cause: Cause | null };
export type PlanItem = { day: number; chapter: string; kind: 'learn' | 'revise' | 'practise'; minutes: number; reason: string };
/**
 * A week of 45-minute blocks. Two of every three go to the chapters with most marks to gain;
 * the third revises a chapter the student already knows, so that it is not forgotten.
 * A student working towards a pass stays with 3 chapters; a top student practises instead of relearning.
 */
export function weekPlan(priority: PlanChapter[], known: { id: string; name: string }[], minutesPerDay: number, days = 7, path: Path = 'build'): PlanItem[] {
  const blocks = Math.max(1, Math.min(8, Math.floor(minutesPerDay / 45))), minutes = Math.min(45, Math.max(20, minutesPerDay));
  const focus = priority.slice(0, path === 'pass' ? 3 : 5), out: PlanItem[] = [], seen = new Map<string, number>();
  let f = 0, r = 0, n = 0;
  if (!focus.length && !known.length) return [];
  for (let day = 0; day < days; day++) {
    const today = new Set<string>();
    for (let b = 0; b < blocks; b++) {
      const revise = known.length > 0 && (n % 3 === 2 || !focus.length);
      n++;
      const list = revise ? known : focus, at = revise ? r++ : f++;
      const c = list[at % list.length];
      if (today.has(c.id)) continue; // never the same chapter twice in a day
      today.add(c.id);
      if (revise) { out.push({ day, chapter: c.id, kind: 'revise', minutes, reason: 'Keep a strong chapter fresh' }); continue; }
      const p = c as PlanChapter, times = seen.get(c.id) ?? 0;
      seen.set(c.id, times + 1);
      out.push({ day, chapter: c.id, kind: times === 0 && path !== 'top' && (p.cause === 'concept' || p.cause === 'forgetting' || !p.cause) ? 'learn' : 'practise', minutes, reason: p.reason });
    }
  }
  return out;
}
/** Try a mistake again after 3, 7 and 21 days. A wrong answer starts the count again. */
export const REVIEW_DAYS = [3, 7, 21];
export function nextReview(stage: number, correct: boolean): { stage: number; days: number | null } {
  if (!correct) return { stage: 0, days: REVIEW_DAYS[0] };
  const next = stage + 1;
  return { stage: next, days: REVIEW_DAYS[next] ?? null };
}
