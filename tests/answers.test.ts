import { expect, it } from 'vitest';
import { formatAnswers, parseAnswers, parseKey, parseMark } from '../src/engine/answers';
import { parseDelimited, safeCell } from '../src/lib/sheet';
const qs = (n: number, num = 0) => Array.from({ length: n }, (_, i) => ({ no: i + 1, kind: i >= n - num ? 'num' as const : 'mcq' as const }));
it('reads a run of letters and keeps blanks', () => {
  expect(parseAnswers('ab-D', qs(4))).toEqual({ answers: { 1: 'A', 2: 'B', 3: '', 4: 'D' }, error: null, given: 4 });
  expect(parseAnswers('1234', qs(4)).answers[4]).toBe('D');
});
it('reads numerical answers and writes them back the same', () => {
  const r = parseAnswers('A, -, -3, 12.5', qs(4, 2));
  expect(r.answers).toEqual({ 1: 'A', 2: '', 3: '-3', 4: '12.5' });
  expect(parseAnswers(formatAnswers(r.answers, qs(4, 2)), qs(4, 2)).answers).toEqual(r.answers);
});
it('rejects too many answers and unknown letters', () => {
  expect(parseAnswers('ABCDA', qs(4)).error).toContain('5 answers'); expect(parseAnswers('ABZ', qs(4)).error).toContain('Q3');
});
it('checks marks against the maximum; empty is missing, not zero', () => {
  expect(parseMark('71', 70).error).toContain('70'); expect(parseMark('', 70)).toEqual({ value: null, error: null }); expect(parseMark('0', 70).value).toBe(0);
  expect(parseMark('-4', 180, -45).value).toBe(-4); expect(parseMark('-4', 70).error).toBeTruthy();
});
it('reads answer keys in both styles, with several correct options', () => {
  expect([...parseKey('1 A\n2) B,C\nQ3 = 12', qs(3, 1), 1).key]).toEqual([[1, ['A']], [2, ['B', 'C']], [3, ['12']]]);
  expect([...parseKey('AB CD', qs(6), 3).key.keys()]).toEqual([3, 4, 5, 6]);
  expect(parseKey('9 A', qs(3), 1).error).toContain('no question 9');
});
it('reads quoted CSV and neutralises formulas', () => {
  expect(parseDelimited('Roll,Name\r\n1,"Rao, A ""B"""')).toEqual([['Roll', 'Name'], ['1', 'Rao, A "B"']]);
  expect(safeCell('=HYPERLINK("x")')).toBe('\'=HYPERLINK("x")'); expect(safeCell(-4)).toBe(-4);
});
