import { average } from './scoring';

export type TestPoint = { date: string; pct: number | null; classAvg: number | null; absent: boolean };
export type Flag = { kind: 'fall' | 'goal' | 'absence' | 'pass' | 'sudden'; text: string; weight: number };

/** Reasons a student may need support. points must be in date order. */
export function supportFlags(points: TestPoint[], opts: { goal?: number | null; predictedHigh?: number | null; max?: number; examName?: string; passRisk?: { subject: string; low: number; need: number }[]; passVerified?: boolean }): Flag[] {
  const flags: Flag[] = [];
  // Compare with the class so that one hard paper does not flag everybody
  const taken = points.filter((p) => p.pct != null).map((p) => ({ ...p, rel: p.pct! - (p.classAvg ?? p.pct!) }));
  const last = taken.slice(-4);
  if (last.length === 4) {
    const steps = last.slice(1).map((p, i) => p.rel - last[i].rel);
    const drop = last[0].rel - last[3].rel;
    if (steps.every((d) => d < 0) && drop >= 8) flags.push({ kind: 'fall', text: `Falling over the last 3 tests: ${Math.round(drop)} points against the class average`, weight: 2 + drop / 10 });
  }
  if (taken.length >= 8) {
    const third = Math.floor(taken.length / 3);
    const early = average(taken.slice(0, third).map((p) => p.rel))!, late = average(taken.slice(-third).map((p) => p.rel))!;
    if (early - late >= 12 && !flags.length) flags.push({ kind: 'fall', text: `Down ${Math.round(early - late)} points against the class since the start of the year`, weight: 2 + (early - late) / 10 });
  }
  const recent = points.slice(-6);
  const missed = recent.filter((p) => p.absent).length;
  if (missed >= 2) flags.push({ kind: 'absence', text: `Absent for ${missed} of the last ${recent.length} tests`, weight: 1 + missed });
  if (taken.length >= 5) {
    const before = taken.slice(0, -1).map((p) => p.rel);
    const m = average(before)!, sd = Math.max(4, Math.sqrt(average(before.map((x) => (x - m) ** 2))!));
    const diff = taken.at(-1)!.rel - m;
    if (diff <= -2.5 * sd) flags.push({ kind: 'sudden', text: `Latest test is ${Math.round(-diff)} points below their usual level`, weight: 2 });
  }
  if (opts.goal && opts.predictedHigh != null && opts.max && opts.goal - opts.predictedHigh > 0.15 * opts.max)
    flags.push({ kind: 'goal', text: `Goal of ${opts.goal} in ${opts.examName} is ${Math.round(opts.goal - opts.predictedHigh)} marks above the predicted range`, weight: 1 + (opts.goal - opts.predictedHigh) / opts.max * 4 });
  for (const p of opts.passRisk ?? []) flags.push({ kind: 'pass', text: `${p.subject}: predicted theory marks could be as low as ${p.low}; ${p.need} needed to pass${opts.passVerified ? '' : ' (pass mark not verified)'}`, weight: 3 });
  return flags;
}
