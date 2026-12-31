import { describe, expect, it } from 'vitest';
import { DEFAULTS, type Question } from '../src/engine/types';
import { average, scoreAnswer, scoreSheet } from '../src/engine/scoring';
import { chapterMastery, likelyCause, type Observation } from '../src/engine/mastery';
import { calibrate, expectedPerQuestion, interpolateRank, kcetMerit, predict } from '../src/engine/predict';
import { studyNext } from '../src/engine/priority';
import { interventionEffect, itemAnalysis } from '../src/engine/analysis';
import { targetProblem } from '../src/engine/eligibility';
import { supportFlags } from '../src/engine/warning';
import { EXAMS, NEET_2026_RANKS, PATTERNS } from '../db/reference/exams';

const q = (no: number, o: Partial<Question> = {}): Question => ({ id: `q${no}`, no, subject: 'PHY', chapter: 'c', kind: 'mcq', marks: 4, negative: 1, correct: ['A'], status: 'normal', ...o });
const paper = (n: number, o?: Partial<Question>, from = 1) => Array.from({ length: n }, (_, i) => q(from + i, o));
const fill = (qs: Question[], right: number, wrong: number, bad = 'B') => Object.fromEntries(qs.slice(0, right + wrong).map((x, i) => [x.no, i < right ? x.correct[0] : bad]));

describe('required cases (SPEC section 6)', () => {
  it('1. NEET 120 correct, 40 wrong, 20 blank = 440', () => {
    const p = PATTERNS.find((x) => x.id === 'NEET-2027')!;
    expect(p.sections.reduce((a, s) => a + s.count, 0)).toBe(180);
    const qs = paper(180, { marks: p.sections[0].marks, negative: p.sections[0].negative });
    expect(scoreSheet(qs, fill(qs, 120, 40))).toMatchObject({ marks: 440, max: 720, blank: 20, lostNegative: 40, lostBlank: 80 });
  });
  it('2. JEE Main = 125', () => {
    const mcq = paper(60), num = paper(15, { kind: 'num', correct: ['7'] }, 61);
    expect(scoreSheet([...mcq, ...num], { ...fill(mcq, 30, 15), ...fill(num, 6, 4, '9') })).toMatchObject({ marks: 125, max: 300 });
  });
  it('3. KCET merit = 74.44%', () => expect(kcetMerit(115, 180, 255, 300)).toBeCloseTo(74.44, 2));
  it('4. small sample = 52.3%, low confidence', () => {
    const obs: Observation[] = Array.from({ length: 5 }, (_, i) => ({ test: 't', daysAgo: 0, attempted: true, correct: i < 2 ? 1 : 0 }));
    const m = chapterMastery(obs, 0.6, DEFAULTS);
    expect(m.score).toBeCloseTo(52.3, 1);
    expect(m.confidence).toBe('low');
  });
  it('5. expected marks = 1.6', () => expect(expectedPerQuestion(0.8, 0.6, 4, 1)).toBeCloseTo(1.6, 10));
  it('6. NEET 550 is about rank 30,370', () => {
    const r = interpolateRank(550, NEET_2026_RANKS.map(([score, value]) => ({ score, value })))!;
    expect(Math.abs(r - 30370) / 30370).toBeLessThan(0.01);
  });
  it('7. an absent student does not change the class average', () => expect(average([60, 80, null])).toBe(average([60, 80])));
  it('8. PCMCs cannot select NEET without an override', () => {
    const neet = EXAMS.find((e) => e.code === 'NEET')!;
    expect(targetProblem(neet, 'PCMC', false)).toContain('Biology');
    expect(targetProblem(neet, 'PCMC', true)).toContain('Biology');
    expect(targetProblem(neet, 'PCMC', true, 'Biology taken as fifth subject')).toBeNull();
    expect(targetProblem(neet, 'PCMB', false)).toBeNull();
    expect(targetProblem(EXAMS[1], 'PCMC', false)).toBeNull();
  });
});

describe('scoring', () => {
  it('bonus gives full marks even when blank; removed and unkeyed questions do not count', () => {
    expect(scoreAnswer(q(1, { status: 'bonus' }), '').marks).toBe(4);
    expect(scoreAnswer(q(1, { status: 'removed' }), 'A')).toMatchObject({ marks: 0, max: 0 });
    expect(scoreAnswer(q(1, { correct: [] }), 'A').outcome).toBe('excluded');
  });
  it('accepts any of several correct options and equal numbers', () => {
    expect(scoreAnswer(q(1, { correct: ['A', 'C'] }), 'c').outcome).toBe('correct');
    expect(scoreAnswer(q(1, { kind: 'num', correct: ['12'] }), '12.0').outcome).toBe('correct');
  });
  it('stays inside the possible range for random sheets', () => {
    for (let t = 0; t < 300; t++) {
      const qs = paper(40), a = Object.fromEntries(qs.map((x) => [x.no, ['A', 'B', ''][Math.floor(Math.random() * 3)]]));
      const s = scoreSheet(qs, a);
      expect(s.marks).toBeGreaterThanOrEqual(-40); expect(s.marks).toBeLessThanOrEqual(160);
      expect(s.correct + s.wrong + s.blank).toBe(40);
      expect(s.marks + s.lostNegative + s.lostWrong + s.lostBlank).toBe(s.max);
    }
  });
});

const obs = (n: number, right: number, o: Partial<Observation> = {}): Observation[] => Array.from({ length: n }, (_, i) => ({ test: 't1', daysAgo: 10, attempted: true, correct: i < right ? 1 : 0, negative: true, ...o }));
describe('mastery and causes', () => {
  it('fewer than 5 questions is "not enough data", never weak', () => expect(chapterMastery(obs(4, 0), 0.5, DEFAULTS)).toMatchObject({ band: 'nodata', score: null }));
  it('no questions is untested', () => expect(chapterMastery([], 0.5, DEFAULTS).band).toBe('untested'));
  it('recent answers matter more', () => {
    const rise = chapterMastery([...obs(10, 2, { daysAgo: 180 }), ...obs(10, 8, { daysAgo: 5 })], 0.5, DEFAULTS).score!;
    const fall = chapterMastery([...obs(10, 8, { daysAgo: 180 }), ...obs(10, 2, { daysAgo: 5 })], 0.5, DEFAULTS).score!;
    expect(rise).toBeGreaterThan(fall + 20);
  });
  const e = { difficulty: 'easy' as const }, m = { difficulty: 'medium' as const }, h = { difficulty: 'hard' as const };
  it.each([
    ['concept', [...obs(6, 2, e), ...obs(6, 3, h), ...obs(1, 0, { attempted: false })]],
    ['application', [...obs(6, 5, e), ...obs(8, 2, h), ...obs(1, 0, { attempted: false })]],
    ['careless', [...obs(8, 5, e), ...obs(8, 7, m)]],
    ['overguess', [...obs(4, 2, e), ...obs(12, 3, m)]],
    ['underattempt', [...obs(10, 8, m), ...obs(8, 0, { attempted: false })]],
    ['forgetting', [...obs(10, 9, { ...m, daysAgo: 150 }), ...obs(10, 4, { ...m, daysAgo: 5 })]],
  ])('recognises %s', (cause, o) => expect(likelyCause(o as Observation[])?.cause).toBe(cause));
});

describe('prediction', () => {
  const subjects = ['PHY', 'CHE', 'BIO'].map((subject) => ({ subject, questions: subject === 'BIO' ? 90 : 45, marks: 4, negative: 1, accuracy: 0.65, attemptRate: 0.9 }));
  const chapters = (evidence: number, tested = 10) => subjects.flatMap((s) => Array.from({ length: 10 }, (_, i) => ({ id: `${s.subject}${i}`, subject: s.subject, expectedQuestions: 1, accuracy: i < tested ? 0.65 : null, attemptRate: 0.9, evidence: i < tested ? evidence : 0 })));
  const run = (o: Partial<Parameters<typeof predict>[0]> = {}) => predict({ subjects, chapters: chapters(20), mocks: [{ daysAgo: 5, pct: 58 }, { daysAgo: 30, pct: 55 }, { daysAgo: 60, pct: 56 }], tests: 8, settings: DEFAULTS, ...o });
  it('gives a range inside the paper', () => {
    const p = run();
    expect(p.low!).toBeLessThan(p.mid!); expect(p.mid!).toBeLessThan(p.high!); expect(p.low!).toBeGreaterThanOrEqual(0); expect(p.high!).toBeLessThanOrEqual(720); expect(p.confidence).toBe('high');
  });
  it('refuses below 40% coverage or 3 tests and says what is missing', () => {
    expect(run({ chapters: chapters(20, 3) })).toMatchObject({ low: null, confidence: 'none' });
    expect(run({ tests: 2 }).missing.join()).toContain('1 more test');
  });
  it('widens with less evidence and with inconsistent mocks', () => {
    const width = (p: ReturnType<typeof run>) => p.high! - p.low!;
    expect(width(run({ chapters: chapters(3, 5) }))).toBeGreaterThan(width(run()));
    expect(width(run({ mocks: [{ daysAgo: 5, pct: 75 }, { daysAgo: 30, pct: 40 }, { daysAgo: 60, pct: 56 }] }))).toBeGreaterThan(width(run()));
  });
  it('rank never extends beyond known points', () => { const p = [{ score: 500, value: 90780 }, { score: 600, value: 10160 }]; expect(interpolateRank(499, p)).toBeNull(); expect(interpolateRank(601, p)).toBeNull(); });
  it('calibration only acts with 10 results', () => {
    const miss = { low: 400, high: 440, actual: 500 };
    expect(calibrate(Array(9).fill(miss)).widen).toBe(1);
    expect(calibrate(Array(10).fill(miss)).widen).toBe(3);
  });
});

describe('advice', () => {
  it('reproduces the Current Electricity example: about 5 marks', () => {
    const [p] = studyNext([{ id: 'x', name: 'Current Electricity', subject: 'PHY', expectedQuestions: 3, accuracy: 0.41, attemptRate: 1, marks: 4, negative: 1 }], 'NEET', 100, DEFAULTS, true);
    expect(p.reason).toBe('Current Electricity: about 3 questions in NEET, your accuracy is about 41%, possible gain about 5 marks.');
  });
  it('finds a wrong answer key', () => {
    const qs = [...paper(9), q(10, { correct: ['D'] })];
    const sheets = Array.from({ length: 20 }, (_, i) => { const answers = { ...fill(qs, i < 10 ? 9 : 3, 0), 10: i < 10 ? 'B' : 'C' }; return { answers, total: scoreSheet(qs, answers).marks }; });
    const r = itemAnalysis(qs, sheets);
    expect(r[9].suspectKey).toBe('B'); expect(r[0].suspectKey).toBeNull();
  });
  it('does not credit a class when similar students improved as much', () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ before: 30 + i, after: 45 + i }));
    expect(interventionEffect(rows, rows)!.verdict).toContain('no clear effect');
    expect(interventionEffect(rows, rows.map((r) => ({ ...r, after: r.before + 2 })))!.extra).toBeCloseTo(13);
  });
  it('one hard paper does not flag a student who fell with the class', () => {
    const p = [60, 55, 50, 30].map((pct, i) => ({ date: `${i}`, pct, classAvg: pct - 5, absent: false }));
    expect(supportFlags(p, {})).toEqual([]);
  });
});
