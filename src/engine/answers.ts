type Q = { no: number; kind: 'mcq' | 'num' };
/** Reads one student's answers for a subject: "ABCD-AC" or, with numerical questions, "A, B, -, 12". */
export function parseAnswers(text: string, questions: Q[]): { answers: Record<string, string>; error: string | null; given: number } {
  const t = text.trim();
  const list = /[,;\s]/.test(t) || questions.some((q) => q.kind === 'num') ? t.split(/\s*[,;]\s*|\s+/) : [...t];
  const answers: Record<string, string> = {};
  if (list.length > questions.length) return { answers, given: list.length, error: `${list.length} answers for ${questions.length} questions` };
  for (const [i, raw] of list.entries()) {
    const q = questions[i], a = normal(raw, q);
    if (a == null) return { answers, given: list.length, error: `Q${q.no}: "${raw}" is not ${q.kind === 'num' ? 'a number' : 'A, B, C, D or -'}` };
    answers[q.no] = a;
  }
  for (const q of questions.slice(list.length)) answers[q.no] = '';
  return { answers, given: list.length, error: null };
}
/** One answer in standard form; '' = blank; null = not valid. Digits 1–4 from OMR files become A–D. */
export function normal(raw: string, q: Q): string | null {
  const a = raw.trim().toUpperCase();
  if (['', '-', '_', '.', '*', 'X'].includes(a)) return '';
  if (q.kind === 'num') return Number.isFinite(Number(a)) ? a : null;
  if (/^[A-D]$/.test(a)) return a;
  return /^[1-4]$/.test(a) ? 'ABCD'[Number(a) - 1] : null;
}
export function formatAnswers(answers: Record<string, string>, questions: Q[]) {
  return questions.map((q) => answers[q.no] || '-').join(questions.some((q) => q.kind === 'num') ? ', ' : '');
}
export const isAbsent = (v: string) => /^(ab|abs|absent)$/i.test(v.trim());
/** A mark typed in a cell. min allows totals below zero when the exam has negative marking. */
export function parseMark(v: string, max: number, min = 0): { value: number | null; error: string | null } {
  const t = v.trim();
  if (!t) return { value: null, error: null };
  const n = Number(t);
  if (!Number.isFinite(n)) return { value: null, error: 'Type a number, or AB for absent' };
  if (n > max) return { value: null, error: `More than the maximum of ${max}` };
  if (n < min) return { value: null, error: min < 0 ? `Lower than ${min}` : 'Marks cannot be negative' };
  return { value: n, error: null };
}
/** "1 A", "1. A,C", "Q1 = 12" on separate lines, or one run of letters starting at a question. */
export function parseKey(text: string, questions: Q[], from: number): { key: Map<number, string[]>; error: string | null } {
  const key = new Map<number, string[]>(), byNo = new Map(questions.map((q) => [q.no, q]));
  const put = (no: number, raw: string) => {
    const q = byNo.get(no);
    if (!q) return `There is no question ${no}`;
    const list = raw.split(/[,/]|\s+or\s+/i).map((x) => normal(x, q));
    if (list.some((x) => !x)) return `Q${no}: "${raw}" is not a valid answer`;
    key.set(no, list as string[]);
    return null;
  };
  const lines = text.trim().split(/\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length && lines.every((l) => /^q?\s*\d+\s*[.):=\t -]+\s*\S+/i.test(l))) {
    for (const l of lines) { const m = /^q?\s*(\d+)\s*[.):=\t -]+\s*(.+)$/i.exec(l)!; const e = put(Number(m[1]), m[2]); if (e) return { key, error: e }; }
  } else {
    const joined = text.trim(), list = /[,;]/.test(joined) ? joined.split(/\s*[,;]\s*/) : /\d{2,}/.test(joined) ? joined.split(/\s+/) : [...joined.replace(/\s+/g, '')];
    for (const [i, a] of list.entries()) { const e = put(from + i, a); if (e) return { key, error: e }; }
  }
  return { key, error: key.size ? null : 'Paste the answer key first' };
}
