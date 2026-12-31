import type { Band, Confidence, Difficulty, Settings } from './types';

/** One question seen, or a chapter mark converted to an equivalent number of questions (n). */
export type Observation = {
  test: string; daysAgo: number; difficulty?: Difficulty | null;
  attempted: boolean; correct: number; // 0..1 share correct
  n?: number; negative?: boolean;
};
const DIFFICULTY_WEIGHT = { easy: 0.8, medium: 1, hard: 1.2 };
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function shrink(correct: number, questions: number, subjectAccuracy: number, k: number) {
  return (correct + k * subjectAccuracy) / (questions + k);
}
export function rawAccuracy(obs: Observation[]): number | null {
  const tried = obs.filter((o) => o.attempted);
  const n = sum(tried.map((o) => o.n ?? 1));
  return n ? sum(tried.map((o) => o.correct * (o.n ?? 1))) / n : null;
}
export type Mastery = {
  score: number | null; band: Band; confidence: Confidence; questions: number; seen: number; tests: number;
  accuracy: number | null; attemptRate: number | null;
};
export function chapterMastery(obs: Observation[], subjectAccuracy: number | null, s: Settings): Mastery {
  const seen = sum(obs.map((o) => o.n ?? 1));
  if (!seen) return { score: null, band: 'untested', confidence: 'none', questions: 0, seen: 0, tests: 0, accuracy: null, attemptRate: null };
  const tried = obs.filter((o) => o.attempted);
  const questions = sum(tried.map((o) => o.n ?? 1));
  const base = { questions: Math.round(questions), seen: Math.round(seen), tests: new Set(obs.map((o) => o.test)).size, accuracy: rawAccuracy(obs), attemptRate: questions / seen };
  if (questions < s.minQuestions || subjectAccuracy == null) return { ...base, score: null, band: 'nodata', confidence: 'none' };
  const w = (o: Observation) => (o.n ?? 1) * DIFFICULTY_WEIGHT[o.difficulty ?? 'medium'] * 0.5 ** (Math.max(0, o.daysAgo) / s.halfLifeDays);
  const score = 100 * shrink(sum(tried.map((o) => w(o) * o.correct)), sum(tried.map(w)), subjectAccuracy, s.k);
  const band: Band = score >= s.bands.strong ? 'strong' : score >= s.bands.steady ? 'steady' : score >= s.bands.needs ? 'needs' : 'weak';
  const confidence: Confidence = questions >= 30 && base.tests >= 3 ? 'high' : questions >= 15 && base.tests >= 2 ? 'medium' : 'low';
  return { ...base, score, band, confidence };
}

export type Cause = 'concept' | 'application' | 'careless' | 'overguess' | 'underattempt' | 'forgetting';
export const CAUSE_TEXT: Record<Cause, string> = {
  concept: 'Concept gap', application: 'Trouble applying the concept', careless: 'Slips on easy questions',
  overguess: 'Too many guesses', underattempt: 'Leaving questions blank', forgetting: 'Needs revision (was stronger earlier)',
};
const pct = (x: number) => `${Math.round(100 * x)}%`;
/** Most likely reason marks are lost in a chapter, with its evidence. null = no clear pattern. */
export function likelyCause(obs: Observation[]): { cause: Cause; evidence: string } | null {
  const count = (o: Observation[]) => sum(o.map((x) => x.n ?? 1));
  const tried = obs.filter((o) => o.attempted);
  if (count(tried) < 8) return null;
  const acc = rawAccuracy(obs)!;
  const attempt = count(tried) / count(obs);
  const at = (d: Difficulty) => { const o = tried.filter((x) => x.difficulty === d); return { n: count(o), acc: rawAccuracy(o) }; };
  const easy = at('easy'), hard = at('hard');

  const days = [...new Set(tried.map((o) => o.daysAgo))].sort((a, b) => a - b);
  for (const cut of days.slice(0, -1)) {
    const recent = tried.filter((o) => o.daysAgo <= cut), early = tried.filter((o) => o.daysAgo > cut);
    if (count(recent) < 5 || count(early) < 5) continue;
    const r = rawAccuracy(recent)!, e = rawAccuracy(early)!;
    if (e >= 0.65 && e - r >= 0.25) return { cause: 'forgetting', evidence: `${pct(e)} correct in earlier tests, ${pct(r)} recently` };
    break;
  }
  if (attempt <= 0.7 && acc >= 0.6) return { cause: 'underattempt', evidence: `${pct(acc)} correct when attempted, but ${pct(1 - attempt)} left blank` };
  const rest = tried.filter((o) => o.difficulty && o.difficulty !== 'easy');
  const restAcc = rawAccuracy(rest);
  if (easy.n >= 4 && restAcc != null && count(rest) >= 4 && restAcc >= 0.6 && easy.acc! <= restAcc - 0.05 && easy.acc! < 0.85)
    return { cause: 'careless', evidence: `${pct(restAcc)} correct on medium and hard questions, but ${pct(easy.acc!)} on easy ones` };
  if (acc >= 0.6) return null;
  if (attempt >= 0.95 && acc < 0.42 && obs.some((o) => o.negative)) return { cause: 'overguess', evidence: `${pct(attempt)} attempted with ${pct(acc)} correct, losing marks to negatives` };
  if (easy.n >= 3 && easy.acc! < 0.6) return { cause: 'concept', evidence: `${pct(easy.acc!)} correct even on easy questions` };
  if (easy.n >= 3 && easy.acc! >= 0.65 && hard.n >= 3 && hard.acc! <= easy.acc! - 0.25) return { cause: 'application', evidence: `${pct(easy.acc!)} correct on easy questions, ${pct(hard.acc!)} on hard ones` };
  return null;
}
