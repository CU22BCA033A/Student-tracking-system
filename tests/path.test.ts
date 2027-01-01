import { expect, it } from 'vitest';
import { overallPath, subjectPath, targetFor, topicGaps, type Path } from '../src/engine/path';
import { weekPlan } from '../src/engine/plan';
const base = { examName: 'NEET', exam: null, board: null, need: null, passVerified: false, recent: null };
const exam = (mid: number, max = 180) => ({ low: mid - 10, mid, max });
it('chooses a path in each subject from expected marks', () => {
  expect(subjectPath({ ...base, exam: exam(140) }).path).toBe('top');
  expect(subjectPath({ ...base, exam: exam(100) }).path).toBe('build');
  expect(subjectPath({ ...base, exam: exam(40) }).path).toBe('pass');
  const p = subjectPath({ ...base, exam: exam(100), board: { low: 15, mid: 24, max: 70 }, need: 21 });
  expect(p).toMatchObject({ path: 'pass', now: 24, need: 21, max: 70 }); expect(p.reason).toContain('not verified');
});
it('uses plain averages early, and never treats missing tests as weak', () => {
  expect(subjectPath(base).path).toBe('start');
  expect(subjectPath({ ...base, recent: { pct: 5, n: 1 } }).path).toBe('start');
  expect(subjectPath({ ...base, recent: { pct: 20, n: 2 } }).path).toBe('pass');
  expect(subjectPath({ ...base, recent: { pct: 82, n: 3 } })).toMatchObject({ path: 'top', now: null });
});
it('a strong student stays on top marks, with the subject that needs care named', () => {
  const s = (name: string, path: Path) => ({ name, path, reason: 'Because', now: null, need: null, max: null });
  expect(overallPath('NEET', exam(560, 720), [s('Physics', 'top'), s('Mathematics', 'pass')], null)).toMatchObject({ path: 'top', reason: expect.stringContaining('Mathematics needs care') });
  expect(overallPath('NEET', exam(350, 720), [s('Physics', 'pass')], null).path).toBe('pass');
  expect(overallPath('NEET', exam(350, 720), [s('Physics', 'build')], null).path).toBe('build');
  expect(overallPath('NEET', null, [s('Physics', 'start')], null).path).toBe('start');
});
it('aims one realistic step ahead', () => {
  expect([targetFor('pass', 0.2, 0.75), targetFor('pass', 0.6, 0.75), targetFor('build', 0.2, 0.75), targetFor('top', 0.8, 0.75)]).toEqual([0.5, 0.75, 0.75, 0.9]);
});
it('finds weak topics from the latest questions only', () => {
  const a = (topic: string, day: number, correct: boolean) => ({ topic, date: `2026-08-${String(day).padStart(2, '0')}`, correct, missed: correct ? 0 : 5 });
  const list = [...[1, 2, 3].map((d) => a('fixed', d, false)), ...Array.from({ length: 10 }, (_, i) => a('fixed', 10 + i, true)), a('bad', 1, false), a('bad', 2, true), a('bad', 3, false), a('once', 1, false), ...[1, 2, 3, 4, 5].map((d) => a('nearly', d, d > 1))];
  expect(topicGaps(list, () => 'build')).toEqual([{ topic: 'bad', seen: 3, right: 1, missed: 10 }]);
  expect(topicGaps(list, () => 'top').map((t) => t.topic)).toEqual(['bad', 'nearly']);
});
it('the plan keeps to three chapters for basics and to practice for top marks', () => {
  const f = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: id, reason: 'r', cause: null }));
  expect(new Set(weekPlan(f, [], 135, 7, 'pass').map((i) => i.chapter)).size).toBe(3);
  expect(weekPlan(f, [], 135, 7, 'top').every((i) => i.kind === 'practise')).toBe(true);
});
