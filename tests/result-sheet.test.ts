// Every PDF in tests/sheets has a different layout and made-up students. Each mark read must equal the one printed.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { analyse, cleanMark, findDates, matchRows, rollKey, sameName, type MarkCol } from '../src/engine/result-sheet';
import { readResultFile } from '../src/lib/result-file';
const dir = `${import.meta.dirname}/sheets/`, file = (n: string) => new File([readFileSync(dir + n)], n);
type Truth = { rows: string[][]; subjects: string[]; date: string | null; title: string; exam: string | null; max: (number | null)[] };
const truth = JSON.parse(readFileSync(`${dir}truth.json`, 'utf8')) as Record<string, Truth>;
it.each(Object.entries(truth))('reads every mark exactly: %s', async (n, t) => {
  const s = await readResultFile(file(`${n}.pdf`));
  expect(s.subjects.map((x) => x.code)).toEqual(t.subjects);
  expect(s.rows.map((r) => [r.cells[s.roll!], r.cells[s.name!], ...s.subjects.map((x) => cleanMark(r.cells[x.col]))])).toEqual(t.rows);
  expect(s.dates[0] ?? null).toBe(t.date); expect(s.title).toBe(t.title); expect(s.exam).toBe(t.exam); expect(s.subjects.map((x) => x.max)).toEqual(t.max);
});
it('says plainly that a scan cannot be read', async () => { await expect(readResultFile(file('scan.pdf'))).rejects.toThrow(/photo or a scan/); });

it('reads dates the Indian way and ignores printing dates', () => {
  expect(findDates(['Printed on 09/02/2026', 'Exam held on 5th Dec 2025'])).toEqual(['2025-12-05']);
  for (const d of ['03/01/2026', '3-1-26', '03.01.2026', '3rd January, 2026', 'Jan 3, 2026', '2026-01-03', '03-Jan-2026']) expect(findDates([`Date: ${d}`])).toEqual(['2026-01-03']);
  expect(findDates(['31/02/2026'])).toEqual([]);
});
it('keeps marks as printed and never turns a blank into zero', () => {
  expect(['45', '045', '12.50', '−4', '40/50', 'ab', 'A', '-', 'NA', '', '0', '4S'].map(cleanMark)).toEqual(['45', '45', '12.5', '-4', '40', 'AB', 'AB', '', '', '', '0', '4S']);
  expect([rollKey('007'), rollKey('PC-07'), rollKey('10')]).toEqual(['7', 'pc07', '10']); expect(sameName('A. Kumar', 'KUMAR A')).toBe(true); expect(sameName('Asha K', 'Bharath N')).toBe(false);
});
it('finds the heading row below a title, in a CSV or Excel sheet', () => {
  const s = analyse([['Example College'], ['NEET Mock 2', '', 'Date', '12.01.2026'], ['Regno', 'Student', 'BOT', 'ZOO', 'CHEM', 'PHY', 'Rank'], ['Max', '', '180', '180', '180', '180'], ['1', 'Asha', '100', '90.5', '120', '80', '1'], ['2', 'Ravi', 'AB', 'AB', 'AB', 'AB', '']]);
  expect(s.subjects).toEqual([{ code: 'PHY', col: 5, max: 180 }, { code: 'CHE', col: 4, max: 180 }, { code: 'BIO', col: 7, max: 360 }]);
  expect(s.rows.map((r) => r.cells[7])).toEqual(['190.5', 'AB']); expect(s.dates).toEqual(['2026-01-12']); expect(s.exam).toBe('NEET');
});
it('takes the subject from the title when there is only one marks column', () => { expect(analyse([['Physics unit test'], ['Roll', 'Name', 'Marks'], ['1', 'Asha', '20']]).subjects).toEqual([{ code: 'PHY', col: 2, max: null }]); });
it('asks, and does not guess, when two columns could be the same subject', () => { expect(analyse([['Roll', 'PHY 1', 'PHY 2', 'CHE'], ['1', '20', '30', '40']]).subjects.map((x) => x.code)).toEqual(['CHE']); });
it('joins rows to students only when certain', () => {
  const people = [['a', '01', 'Asha Kumar'], ['b', '02', 'Bharath Naik'], ['c', '03', 'Chaya Rao'], ['d', '04', 'Divya Rao']].map(([id, roll, name]) => ({ id, roll, name, section: 'A', section_id: 's' }));
  const s = analyse([['Roll', 'Name', 'PHY', 'CHE', 'Total'], ['1', 'ASHA KUMAR', '40', '30', '70'], ['2', 'Chaya Rao', '20', '20', '40'], ['99', 'Divya Rao', '10', '', '10'], ['03', 'Chaya R', '55', '1', '56'], ['4', 'Nobody Here', '1', '2', '4']]);
  const cols: MarkCol[] = s.subjects.map((x) => ({ key: x.code, label: x.code, code: x.code, col: x.col, max: 50, min: 0 }));
  const { rows } = matchRows(s, people, cols);
  expect(rows.map((r) => r.student?.id ?? null)).toEqual(['a', null, 'd', 'c', null]);
  expect(rows[0]).toMatchObject({ cells: ['40', '30'], problems: [], checks: [] });
  expect(rows[2].checks.join()).toMatch(/matched by name.*CHE is empty.*not as zero/); expect(rows[3].problems.join()).toMatch(/55 is more than the maximum 50/);
  const fixed = matchRows(s, people, cols, { students: { [rows[1].line]: 'a' } }).rows; expect(fixed[0].problems.join()).toMatch(/more than once/);
});
it('reads a list of students from a PDF, also with only one number in each row', async () => {
  const s = await readResultFile(file('list.pdf'), true);
  expect(s.rows.map((r) => [r.cells[s.roll!], r.cells[s.name!], r.cells[s.section!]])).toEqual(Array.from({ length: 50 }, (_, i) => [`26PU${String(i + 1).padStart(3, '0')}`, `${['Asha Kumar', 'Bharath M S', 'Chaya Rao'][i % 3]}`, i % 2 ? 'PCMB B' : 'PCMB A']));
});
