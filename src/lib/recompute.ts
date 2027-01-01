// Turns stored marks into results, mastery, predictions and flags. Runs with full access
// after the caller has checked permission, always inside one college.
import type { Sql, TransactionSql } from 'postgres';
import { ENGINE_VERSION, type Question, type Settings } from '../engine/types';
import { average, scoreAnswer, scoreSheet } from '../engine/scoring';
import { chapterMastery, likelyCause, rawAccuracy, shrink, type Observation } from '../engine/mastery';
import { calibrate, kcetMerit, predict, type ChapterInput, type Mock, type Prediction } from '../engine/predict';
import { supportFlags, type TestPoint } from '../engine/warning';
import { overallPath, subjectPath, type Part } from '../engine/path';
import { streamSubjects } from '../engine/eligibility';
import { mergeSettings } from './settings';

type Db = Sql | TransactionSql;
type Row = Record<string, any>; // eslint-disable-line
const group = <T,>(rows: Iterable<T>, key: (r: T) => string) => { const m = new Map<string, T[]>(); for (const r of rows) { const k = key(r); const a = m.get(k); if (a) a.push(r); else m.set(k, [r]); } return m; };
export const toQuestion = (r: Row): Question => ({ id: r.id, no: r.no, subject: r.subject_code, chapter: r.chapter_id, topic: r.topic_id, difficulty: r.difficulty, kind: r.kind, marks: r.marks, negative: r.negative, correct: r.correct, status: r.status });
/** Chapter marks (level 2) have no question count, so marks are converted at the exam's marks per question (board: 3). */
const MARKS_PER_QUESTION: Record<string, number> = { NEET: 4, JEE_MAIN: 4, KCET: 1, BOARD: 3 };

export async function insertMany(db: Db, table: string, rows: Row[], suffix = '') {
  for (let i = 0; i < rows.length; i += 1500) {
    const part = rows.slice(i, i + 1500);
    await db`insert into ${db(table)} ${db(part as never)} ${db.unsafe(suffix)}`;
  }
}

/** Results and class averages for one test. Returns the students affected. */
export async function recomputeTest(db: Db, collegeId: string, testId: string): Promise<string[]> {
  const qs = (await db`select * from questions where test_id = ${testId} and college_id = ${collegeId} order by no`).map(toQuestion);
  const entries = await db`select e.student_id, e.status, s.section_id from test_entries e join students s on s.id = e.student_id where e.test_id = ${testId} and e.college_id = ${collegeId}`;
  const present = new Map(entries.filter((e) => e.status === 'present').map((e) => [e.student_id as string, e.section_id as string]));
  const before = await db`select distinct student_id from results where test_id = ${testId}`;
  const out: Row[] = [];
  if (qs.length) {
    const bySubject = group(qs, (q) => q.subject);
    for (const r of await db`select * from responses where test_id = ${testId}`) {
      if (!present.has(r.student_id)) continue;
      const s = scoreSheet(bySubject.get(r.subject_code) ?? [], r.answers);
      if (s.max > 0) out.push({ college_id: collegeId, test_id: testId, student_id: r.student_id, subject_code: r.subject_code, marks: s.marks, max_marks: s.max, correct: s.correct, wrong: s.wrong, blank: s.blank, lost_negative: s.lostNegative, lost_blank: s.lostBlank, lost_wrong: s.lostWrong });
    }
  } else {
    const rows = await db`select m.student_id, p.subject_code, sum(m.marks) as marks, sum(p.max_marks) as max from part_marks m join test_parts p on p.id = m.part_id where p.test_id = ${testId} group by 1, 2`;
    for (const r of rows) if (present.has(r.student_id)) out.push({ college_id: collegeId, test_id: testId, student_id: r.student_id, subject_code: r.subject_code, marks: r.marks, max_marks: r.max, correct: null, wrong: null, blank: null, lost_negative: null, lost_blank: null, lost_wrong: null });
  }
  await db`delete from results where test_id = ${testId}`;
  await insertMany(db, 'results', out);
  await db`delete from cohort_stats where test_id = ${testId}`;
  const stats: Row[] = [];
  for (const [section, rows] of group(out, (r) => present.get(r.student_id)!)) {
    const add = (subject_code: string, pcts: number[]) => stats.push({ college_id: collegeId, test_id: testId, section_id: section, subject_code, n: pcts.length, avg_pct: average(pcts)! });
    for (const [subject, rs] of group(rows, (r) => r.subject_code)) add(subject, rs.map((r) => (100 * r.marks) / r.max_marks));
    add('ALL', [...group(rows, (r) => r.student_id).values()].map((rs) => (100 * rs.reduce((a, r) => a + r.marks, 0)) / rs.reduce((a, r) => a + r.max_marks, 0)));
  }
  await insertMany(db, 'cohort_stats', stats);
  return [...new Set([...entries, ...before].map((e) => e.student_id as string))];
}

export type PredictionDetail = Omit<Prediction, 'low' | 'high' | 'max' | 'confidence'> & {
  weightsVerified: boolean; patternYear: number; patternVerified: boolean;
  merit?: { low: number; high: number; mid: number; boardLow: number; boardHigh: number; practicalAssumed: boolean } | null; meritMissing?: string[];
  internal?: { subject: string; marks: number | null; max: number }[];
};

/** Mastery, predictions and support flags for the given students. */
export async function recomputeStudents(db: Db, collegeId: string, ids: string[], today = new Date()) {
  if (!ids.length) return;
  const [college] = await db`select settings from colleges where id = ${collegeId}`;
  const settings: Settings = mergeSettings(college.settings);
  const students = await db`select s.*, c.class_year, c.stream from students s join sections c on c.id = s.section_id where s.college_id = ${collegeId} and s.id in ${db(ids)}`;
  const tests = new Map((await db`select id, name, held_on, exam_code, kind, level from tests where college_id = ${collegeId} and not is_template and held_on <= ${today.toISOString().slice(0, 10)}`).map((t) => [t.id as string, t]));
  const questions = group((await db`select q.* from questions q join tests t on t.id = q.test_id where q.college_id = ${collegeId} and not t.is_template`), (q) => `${q.test_id}|${q.subject_code}`);
  const qCache = new Map([...questions].map(([k, v]) => [k, v.map(toQuestion)]));
  const entries = group(await db`select * from test_entries where student_id in ${db(ids)}`, (r) => r.student_id);
  const responses = group(await db`select test_id, student_id, subject_code, answers from responses where student_id in ${db(ids)}`, (r) => r.student_id);
  const parts = group(await db`select m.student_id, m.marks, p.test_id, p.subject_code, p.chapter_id, p.component, p.max_marks from part_marks m join test_parts p on p.id = m.part_id where m.student_id in ${db(ids)}`, (r) => r.student_id);
  const results = group(await db`select test_id, student_id, subject_code, marks, max_marks from results where student_id in ${db(ids)}`, (r) => r.student_id);
  const cohort = new Map((await db`select test_id, section_id, avg_pct from cohort_stats where college_id = ${collegeId} and subject_code = 'ALL'`).map((r) => [`${r.test_id}|${r.section_id}`, r.avg_pct as number]));
  const chapters = await db`select id, subject_code, class_year, exams from chapters`;
  const subjects = new Map((await db`select * from subjects`).map((s) => [s.code as string, s]));
  const exams = new Map((await db`select * from exams`).map((e) => [e.code as string, e]));
  const patterns = await db`select * from exam_patterns order by year`;
  const weights = new Map((await db`select exam_code, chapter_id, questions from chapter_weightages where college_id = ${collegeId}`).map((w) => [`${w.exam_code}|${w.chapter_id}`, w.questions as number]));
  const targets = group(await db`select * from student_targets where student_id in ${db(ids)}`, (r) => r.student_id);
  const actuals = group(await db`select exam_code, score, predicted_low, predicted_high from actual_results where college_id = ${collegeId} and predicted_low is not null`, (r) => r.exam_code);
  const widen = (exam: string) => calibrate((actuals.get(exam) ?? []).map((r) => ({ low: r.predicted_low, high: r.predicted_high, actual: r.score }))).widen;
  const ago = (d: string) => Math.max(0, Math.round((today.getTime() - Date.parse(d)) / 86400000));

  const mastery: Row[] = [], predictions: Row[] = [], flags: Row[] = [], paths: Row[] = [];
  const oldPaths = new Map((await db`select * from student_paths where student_id in ${db(ids)}`).map((r) => [`${r.student_id}|${r.subject_code}`, r]));
  for (const st of students) {
    const presentIn = new Set((entries.get(st.id) ?? []).filter((e) => e.status === 'present' && tests.has(e.test_id)).map((e) => e.test_id as string));
    const obs = new Map<string, Observation[]>(), subjObs = new Map<string, Observation[]>();
    const add = (subject: string, chapter: string | null, o: Observation) => {
      (subjObs.get(subject) ?? subjObs.set(subject, []).get(subject)!).push(o);
      if (chapter) (obs.get(chapter) ?? obs.set(chapter, []).get(chapter)!).push(o);
    };
    for (const r of responses.get(st.id) ?? []) {
      if (!presentIn.has(r.test_id)) continue;
      const t = tests.get(r.test_id)!;
      for (const q of qCache.get(`${r.test_id}|${r.subject_code}`) ?? []) {
        const { outcome } = scoreAnswer(q, r.answers[q.no]);
        if (outcome === 'excluded' || outcome === 'bonus') continue;
        add(q.subject, q.chapter, { test: t.id, daysAgo: ago(t.held_on), difficulty: q.difficulty, attempted: outcome !== 'blank', correct: outcome === 'correct' ? 1 : 0, negative: q.negative > 0 });
      }
    }
    for (const p of parts.get(st.id) ?? []) {
      if (!presentIn.has(p.test_id) || p.component === 'internal') continue;
      const t = tests.get(p.test_id)!;
      add(p.subject_code, p.chapter_id, { test: t.id, daysAgo: ago(t.held_on), attempted: true, correct: p.marks / p.max_marks, n: p.max_marks / MARKS_PER_QUESTION[t.exam_code] });
    }
    const subjAcc = new Map([...subjObs].map(([s, o]) => [s, rawAccuracy(o)]));
    const subjAttempt = (s: string) => { const o = subjObs.get(s) ?? []; const n = o.reduce((a, x) => a + (x.n ?? 1), 0); return n ? o.filter((x) => x.attempted).reduce((a, x) => a + (x.n ?? 1), 0) / n : null; };
    const mine = streamSubjects(st.stream, st.extra_biology);
    const estimates = new Map<string, { accuracy: number | null; attemptRate: number | null; evidence: number }>();
    for (const c of chapters) {
      const o = obs.get(c.id);
      if (!o || !mine.includes(c.subject_code)) continue;
      const sa = subjAcc.get(c.subject_code) ?? null;
      const m = chapterMastery(o, sa, settings);
      const cause = m.band === 'weak' || m.band === 'needs' || m.band === 'steady' ? likelyCause(o) : null;
      estimates.set(c.id, { accuracy: m.score != null ? m.score / 100 : m.accuracy != null && sa != null ? shrink(m.accuracy * m.questions, m.questions, sa, settings.k) : null, attemptRate: m.attemptRate, evidence: m.questions });
      mastery.push({ college_id: collegeId, student_id: st.id, chapter_id: c.id, subject_code: c.subject_code, score: m.score, band: m.band, confidence: m.confidence, questions: m.questions, tests: m.tests, accuracy: m.accuracy, attempt_rate: m.attemptRate, cause: cause?.cause ?? null, cause_evidence: cause?.evidence ?? null });
    }

    const res = results.get(st.id) ?? [];
    const pctOf = (testId: string, subs: string[]) => { const r = res.filter((x) => x.test_id === testId && subs.includes(x.subject_code)); const max = r.reduce((a, x) => a + x.max_marks, 0); return max && r.length === subs.length ? (100 * r.reduce((a, x) => a + x.marks, 0)) / max : null; };
    const runExam = (code: string, year: number) => {
      const pattern = patterns.filter((p) => p.exam_code === code && p.year <= year).at(-1) ?? patterns.find((p) => p.exam_code === code)!;
      const board = code === 'BOARD';
      const subs = code === 'KCET' ? ['PHY', 'CHE', 'MAT'] : exams.get(code)!.subjects.filter((s: string) => mine.includes(s));
      const full = [...presentIn].map((id) => tests.get(id)!).filter((t) => t.kind === 'full' && t.exam_code === code);
      const mocksFor = (s: string[]): Mock[] => full.flatMap((t) => { const pct = pctOf(t.id, s); return pct == null ? [] : [{ daysAgo: ago(t.held_on), pct: Math.max(0, pct) }]; });
      const list: ChapterInput[] = chapters.filter((c) => subs.includes(c.subject_code) && c.exams.includes(code)).map((c) => {
        const e = estimates.get(c.id);
        const hasWeights = chapters.some((x) => x.subject_code === c.subject_code && weights.has(`${code}|${x.id}`));
        return { id: c.id, subject: c.subject_code, expectedQuestions: hasWeights ? weights.get(`${code}|${c.id}`) ?? 0 : 1, accuracy: e?.accuracy ?? null, attemptRate: e?.attemptRate ?? null, evidence: e?.evidence ?? 0 };
      });
      const p = predict({
        subjects: subs.map((s: string) => {
          const rows = pattern.sections.filter((x: Row) => x.subject === s);
          return { subject: s, questions: board ? subjects.get(s)!.board_theory : rows.reduce((a: number, r: Row) => a + r.count, 0), marks: board ? 1 : rows[0].marks, negative: board ? 0 : rows[0].negative, accuracy: subjAcc.get(s) ?? null, attemptRate: subjAttempt(s) };
        }),
        chapters: list, mocks: mocksFor(subs), mocksBySubject: Object.fromEntries(subs.map((s: string) => [s, mocksFor([s])])),
        tests: [...presentIn].filter((id) => res.some((r) => r.test_id === id && subs.includes(r.subject_code))).length,
        settings, widen: widen(code), continuous: board, mockCoversAll: full.some((t) => t.level === 'totals' && pctOf(t.id, subs) != null),
      });
      return { p, pattern, weightsVerified: subs.every((s: string) => chapters.some((c) => c.subject_code === s && weights.has(`${code}|${c.id}`))) };
    };
    const tgt = targets.get(st.id) ?? [];
    const boardYear = tgt.find((t) => t.exam_code === 'BOARD')?.exam_year ?? tgt[0]?.exam_year ?? today.getFullYear();
    const board = runExam('BOARD', boardYear);
    const internal = mine.map((s) => {
      const r = (parts.get(st.id) ?? []).filter((p) => p.component === 'internal' && p.subject_code === s && presentIn.has(p.test_id));
      const max = subjects.get(s)!.board_internal as number;
      return { subject: s, max, marks: r.length ? Math.round((max * r.reduce((a, x) => a + x.marks, 0)) / r.reduce((a, x) => a + x.max_marks, 0)) : null };
    });
    const today10 = today.toISOString().slice(0, 10);
    let primary: { p: Prediction; high: number | null; max: number; goal: number | null; name: string } | null = null;
    for (const t of tgt) {
      const { p, pattern, weightsVerified } = t.exam_code === 'BOARD' ? board : runExam(t.exam_code, t.exam_year);
      const detail: PredictionDetail = { mid: p.mid, coverage: p.coverage, tests: p.tests, mocks: p.mocks, missing: p.missing, perSubject: p.perSubject, weightsVerified, patternYear: pattern.year, patternVerified: pattern.verified };
      if (t.exam_code === 'BOARD') detail.internal = internal;
      if (t.exam_code === 'KCET' && p.low != null) {
        const pcm = ['PHY', 'CHE', 'MAT'], b = board.p.perSubject.filter((x) => pcm.includes(x.subject));
        if (b.length === 3) {
          const whole = (k: 'low' | 'mid' | 'high') => b.reduce((a, x) => { const i = internal.find((y) => y.subject === x.subject)!; return a + x[k] + (i.marks ?? (x[k] / x.max) * i.max); }, 0);
          const m = (k: 'low' | 'mid' | 'high') => kcetMerit(p[k]!, p.max, whole(k), 300, pattern.rules.merit.exam_weight);
          detail.merit = { low: m('low'), mid: m('mid'), high: m('high'), boardLow: Math.round(whole('low')), boardHigh: Math.round(whole('high')), practicalAssumed: internal.some((i) => pcm.includes(i.subject) && i.marks == null) };
        } else detail.meritMissing = board.p.missing;
      }
      if (t.is_primary) primary = { p, high: p.high, max: p.max, goal: t.goal_score, name: exams.get(t.exam_code)!.short_name };
      predictions.push({ college_id: collegeId, student_id: st.id, exam_code: t.exam_code, made_on: today10, low: p.low, high: p.high, max_score: p.max, confidence: p.confidence, detail, engine_version: ENGINE_VERSION });
    }

    const points: TestPoint[] = (entries.get(st.id) ?? []).filter((e) => tests.has(e.test_id)).map((e) => {
      const r = res.filter((x) => x.test_id === e.test_id), max = r.reduce((a, x) => a + x.max_marks, 0);
      return { date: tests.get(e.test_id)!.held_on as string, pct: max ? (100 * r.reduce((a, x) => a + x.marks, 0)) / max : null, classAvg: cohort.get(`${e.test_id}|${st.section_id}`) ?? null, absent: e.status === 'absent' };
    }).sort((a, b) => a.date.localeCompare(b.date));
    const passPct = (board.pattern.rules.pass_subject_pct ?? 30) / 100;
    const passRisk = st.class_year === 2 ? board.p.perSubject.map((x) => ({ subject: subjects.get(x.subject)!.name as string, low: x.low, mid: x.mid, need: Math.ceil(passPct * x.max) })).filter((x) => x.low < x.need && x.mid < 1.35 * x.need) : [];
    const taken = [...presentIn].sort((a, b) => tests.get(b)!.held_on.localeCompare(tests.get(a)!.held_on));
    const recent = (code: string | null) => {
      const v = taken.flatMap((id) => { const r = res.filter((x) => x.test_id === id && (!code || x.subject_code === code)), max = r.reduce((a, x) => a + x.max_marks, 0); return max ? [(100 * r.reduce((a, x) => a + x.marks, 0)) / max] : []; }).slice(0, 5);
      return v.length ? { pct: average(v)!, n: v.length } : null;
    };
    const addPath = (subject_code: string, x: ReturnType<typeof subjectPath>) => {
      const old = oldPaths.get(`${st.id}|${subject_code}`), same = old?.path === x.path;
      paths.push({ college_id: collegeId, student_id: st.id, subject_code, path: x.path, reason: x.reason, now: x.now, need: x.need, max: x.max, previous: same ? old!.previous : old?.path ?? null, since: same ? old!.since : today10 });
    };
    const examName = primary?.name ?? 'the exam', bySubject = mine.map((code) => {
      const part = (p: Prediction | undefined): Part | null => (p?.low == null ? null : p.perSubject.find((x) => x.subject === code) ?? null), b = part(board.p);
      return { code, name: subjects.get(code)!.name as string, ...subjectPath({ examName, exam: part(primary?.p), board: b, need: b && Math.ceil(passPct * b.max), passVerified: board.pattern.verified, recent: recent(code) }) };
    });
    for (const x of bySubject) addPath(x.code, x);
    addPath('ALL', overallPath(examName, primary?.p.low != null ? { low: primary.p.low, mid: primary.p.mid!, max: primary.p.max } : null, bySubject, recent(null)));
    const f = supportFlags(points, { goal: primary?.goal, predictedHigh: primary?.high, max: primary?.max, examName: primary?.name, passRisk, passVerified: board.pattern.verified });
    if (f.length) flags.push({ college_id: collegeId, student_id: st.id, reasons: f, score: f.reduce((a, x) => a + x.weight, 0) });
  }
  // keep any cause a lecturer has corrected
  const overrides = new Map((await db`select student_id, chapter_id, cause_override from mastery where student_id in ${db(ids)} and cause_override is not null`).map((r) => [`${r.student_id}|${r.chapter_id}`, r.cause_override]));
  await db`delete from mastery where student_id in ${db(ids)}`;
  await insertMany(db, 'mastery', mastery.map((m) => ({ ...m, cause_override: overrides.get(`${m.student_id}|${m.chapter_id}`) ?? null })));
  await db`delete from predictions where student_id in ${db(ids)} and made_on = ${today.toISOString().slice(0, 10)}`;
  await insertMany(db, 'predictions', predictions.map((p) => ({ ...p, detail: db.json(p.detail) })));
  await db`delete from student_paths where student_id in ${db(ids)}`;
  await insertMany(db, 'student_paths', paths);
  await db`delete from support_flags where student_id in ${db(ids)}`;
  await insertMany(db, 'support_flags', flags.map((f) => ({ ...f, reasons: db.json(f.reasons) })));
}

export async function recalculate(db: Sql, collegeId: string, testId: string) {
  await db.begin(async (tx) => {
    // one recalculation at a time per college
    await tx`select pg_advisory_xact_lock(hashtext(${collegeId}))`;
    await recomputeStudents(tx, collegeId, await recomputeTest(tx, collegeId, testId));
  });
}
