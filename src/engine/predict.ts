import type { Confidence, Settings } from './types';

export function expectedPerQuestion(attemptRate: number, accuracy: number, marks: number, penalty: number) {
  return attemptRate * (accuracy * marks - (1 - accuracy) * penalty);
}
/** With no penalty a sensible student answers everything; blanks become guesses worth 1 in 4. */
export function expectedNoPenalty(attemptRate: number, accuracy: number, marks: number) {
  return marks * (attemptRate * accuracy + (1 - attemptRate) * 0.25);
}
/** KCET engineering merit %. */
export function kcetMerit(kcet: number, kcetMax: number, board: number, boardMax: number, examWeight = 0.5) {
  return 100 * (examWeight * (kcet / kcetMax) + (1 - examWeight) * (board / boardMax));
}

export type ChapterInput = {
  id: string; subject: string; expectedQuestions: number;
  accuracy: number | null; attemptRate: number | null; evidence: number; // questions attempted
};
export type SubjectInput = { subject: string; questions: number; marks: number; negative: number; accuracy: number | null; attemptRate: number | null };
export type Mock = { daysAgo: number; pct: number };
export type Prediction = {
  low: number | null; mid: number | null; high: number | null; max: number; confidence: Confidence;
  coverage: number; tests: number; mocks: number; missing: string[]; perSubject: { subject: string; low: number; mid: number; high: number; max: number }[];
};
const Z80 = 1.28; // ranges aim to contain the real score about 8 times in 10

function combine(chapterMid: number, chapterSd: number, mocks: Mock[], max: number, s: Settings) {
  if (!mocks.length) return { mid: chapterMid, sd: chapterSd };
  const w = mocks.map((m) => 0.5 ** (m.daysAgo / s.halfLifeDays));
  const total = w.reduce((a, b) => a + b, 0);
  const mean = mocks.reduce((a, m, i) => a + w[i] * m.pct, 0) / total;
  const spread = Math.sqrt(mocks.reduce((a, m, i) => a + w[i] * (m.pct - mean) ** 2, 0) / total);
  const mockMid = (mean / 100) * max;
  const mockSd = (Math.max(spread, 4) / 100) * max * Math.sqrt(1 + 1 / mocks.length);
  const share = mocks.length / (mocks.length + 2);
  return {
    mid: share * mockMid + (1 - share) * chapterMid,
    sd: Math.hypot(share * mockSd, (1 - share) * chapterSd) + 0.25 * Math.abs(mockMid - chapterMid),
  };
}

/**
 * Score range for an exam: a chapter-by-chapter estimate blended with full mocks,
 * which count for n/(n+2) of the answer. widen comes from past accuracy (see calibrate).
 */
export function predict(input: {
  subjects: SubjectInput[]; chapters: ChapterInput[]; mocks: Mock[]; mocksBySubject?: Record<string, Mock[]>;
  tests: number; settings: Settings; widen?: number; continuous?: boolean; mockCoversAll?: boolean;
}): Prediction {
  const { subjects, chapters, mocks, tests, settings, widen = 1 } = input;
  const max = subjects.reduce((a, s) => a + s.questions * s.marks, 0);
  const share = (s: SubjectInput, c: ChapterInput) => {
    const total = chapters.filter((x) => x.subject === s.subject).reduce((a, x) => a + x.expectedQuestions, 0);
    return total ? (c.expectedQuestions / total) * s.questions : 0;
  };
  let covered = 0, all = 0;
  const missing: string[] = [];
  const parts = subjects.map((s) => {
    let mid = 0, variance = 0, tested = 0, qs = 0;
    for (const c of chapters.filter((x) => x.subject === s.subject)) {
      const q = share(s, c);
      const has = c.evidence > 0 && c.accuracy != null;
      const acc = has ? c.accuracy! : s.accuracy ?? 0.25;
      const att = has ? c.attemptRate ?? 1 : s.attemptRate ?? 1;
      const se = has ? Math.sqrt(Math.max(acc * (1 - acc), 0.04) / (c.evidence + settings.k)) : 0.2;
      if (input.continuous) {
        mid += q * s.marks * att * acc;
        variance += (q * s.marks * se) ** 2;
      } else {
        mid += q * (s.negative ? expectedPerQuestion(att, acc, s.marks, s.negative) : expectedNoPenalty(att, acc, s.marks));
        variance += q * att * acc * (1 - acc) * (s.marks + s.negative) ** 2 + (q * att * (s.marks + s.negative) * se) ** 2;
      }
      qs += q; if (has) tested += q;
    }
    covered += tested * s.marks; all += qs * s.marks;
    const sMax = s.questions * s.marks;
    // 3% of the paper for differences between college tests and the real exam
    const c = combine(mid, Math.sqrt(variance) + 0.03 * sMax, input.mocksBySubject?.[s.subject] ?? [], sMax, settings);
    if (s.accuracy == null && !(input.mocksBySubject?.[s.subject]?.length)) missing.push(`No marks yet in ${s.subject}`);
    return { subject: s.subject, max: sMax, chapterMid: mid, chapterSd: Math.sqrt(variance) + 0.03 * sMax, ...c };
  });
  const coverage = input.mockCoversAll ? 1 : all ? covered / all : 0;
  if (tests < 3) missing.push(`${3 - tests} more test${tests === 2 ? '' : 's'} needed (at least 3)`);
  if (coverage < 0.4) missing.push(`Only ${Math.round(100 * coverage)}% of the syllabus has been tested (at least 40% needed)`);
  const base = { max, coverage, tests, mocks: mocks.length };
  if (missing.length) return { ...base, low: null, mid: null, high: null, confidence: 'none', missing, perSubject: [] };

  // Errors in different subjects partly move together (a good or bad day), so add half linearly
  const linear = parts.reduce((a, p) => a + p.chapterSd, 0), quad = Math.hypot(...parts.map((p) => p.chapterSd));
  const whole = combine(parts.reduce((a, p) => a + p.chapterMid, 0), (linear + quad) / 2, mocks, max, settings);
  const range = (mid: number, sd: number, top: number) => {
    const clamp = (x: number) => Math.min(top, Math.max(0, x));
    const step = top >= 200 ? 5 : 1;
    return { low: Math.floor(clamp(mid - Z80 * sd * widen) / step) * step, mid: clamp(mid), high: Math.min(top, Math.ceil(clamp(mid + Z80 * sd * widen) / step) * step) };
  };
  const confidence: Confidence = coverage >= 0.7 && mocks.length >= 3 && tests >= 6 ? 'high' : coverage >= 0.5 && tests >= 4 && mocks.length >= 1 ? 'medium' : 'low';
  return { ...base, ...range(whole.mid, whole.sd, max), confidence, missing: [], perSubject: parts.map((p) => ({ subject: p.subject, max: p.max, ...range(p.mid, p.sd, p.max) })) };
}

export type RankPoint = { score: number; value: number };
/** Interpolates on a log scale between known points. Outside them the answer is null, never a guess. */
export function interpolateRank(score: number, points: RankPoint[]): number | null {
  const p = [...points].sort((a, b) => a.score - b.score);
  for (let i = 0; i + 1 < p.length; i++) {
    if (score >= p[i].score && score <= p[i + 1].score) {
      const t = (score - p[i].score) / (p[i + 1].score - p[i].score);
      return Math.exp(Math.log(p[i].value) * (1 - t) + Math.log(p[i + 1].value) * t);
    }
  }
  return null;
}

/** How past ranges did, and how much to widen future ones. Needs 10 results before it changes anything. */
export function calibrate(rows: { low: number; high: number; actual: number }[]) {
  if (!rows.length) return { n: 0, averageError: null, inside: null, widen: 1 };
  const errors = rows.map((r) => Math.abs(r.actual - (r.low + r.high) / 2));
  const inside = rows.filter((r) => r.actual >= r.low && r.actual <= r.high).length / rows.length;
  const ratios = rows.map((r, i) => errors[i] / Math.max(1, (r.high - r.low) / 2)).sort((a, b) => a - b);
  const q80 = ratios[Math.min(ratios.length - 1, Math.ceil(0.8 * ratios.length) - 1)];
  return { n: rows.length, averageError: errors.reduce((a, b) => a + b, 0) / rows.length, inside, widen: rows.length >= 10 ? Math.min(3, Math.max(0.8, q80)) : 1 };
}
