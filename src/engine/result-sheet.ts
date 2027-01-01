import { isAbsent, parseMark } from './answers';
/**
 * Reads a result sheet of any layout: finds the heading row, what each column is, the date and the marks.
 * It never guesses a mark. Anything it cannot place is reported so that a person can decide.
 */
export type Column = { label: string; samples: string[] };
export type SheetRow = { line: number; cells: string[] };
export type Sheet = {
  title: string | null; dates: string[]; exam: string | null; columns: Column[]; rows: SheetRow[]; skipped: string[]; headed: boolean;
  roll: number | null; name: number | null; section: number | null; total: number | null;
  subjects: { code: string; col: number; max: number | null }[];
};
const norm = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/\b(roll|reg|regn|adm)(no|number)\b/g, '$1 no').replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2').replace(/[^a-z0-9%#]+/g, ' ').trim();
const SUBJECTS: [string, RegExp][] = [
  ['PHY', /\b(phy|phys|physics)\b/], ['CHE', /\b(che|chem|chemistry)\b/], ['MAT', /\b(mat|math|maths|mathematics)\b/], ['BIO', /\b(bio|biology)\b/], ['BOT', /\b(bot|botany)\b/], ['ZOO', /\b(zoo|zool|zoology)\b/],
  ['CSC', /\b(csc|cs|comp|computer|computers)\b/], ['LN1', /\b(first lang(uage)?|lang(uage)? ?(1|i))\b/], ['LN2', /\b(second lang(uage)?|lang(uage)? ?(2|ii))\b/],
];
const LETTER: Record<string, string> = { p: 'PHY', c: 'CHE', m: 'MAT', b: 'BIO' };
const SUBJECT_CODES = new Set([...SUBJECTS.map(([c]) => c)]);
const PART = /\b(rank|correct|right|wrong|incorrect|attempted|unattempted|attempts|blank|left|negative|neg|percent|percentage|percentile|accuracy|grade|answers|r|w|u)\b|%/;
const MAIN = /\b(marks?|score|total|secured|obtained|net)\b/;
type Role = 'sl' | 'roll' | 'name' | 'section' | 'total' | 'other';
/** What a heading means, when it is not a subject. */
function roleOf(label: string): Role | null {
  const t = norm(label);
  if (/^(sl|s|sr|si|serial)( ?(no|number))?$|^#$|^no$/.test(t)) return 'sl';
  if (/\b(roll|reg|regn|regd|register|registration|admission|adm|enrol\w*|hall ticket|student id|application|usn|htno)\b/.test(t)) return 'roll';
  if (/\b(name|student|students|candidate)\b/.test(t) && !/\b(father|mother|parent|guardian|college|school|test|exam)\b/.test(t)) return 'name';
  if (/\b(section|sec|class|batch|division|div)\b/.test(t)) return 'section';
  if (PART.test(t) || /\b(result|remarks?|dob|birth|sign|signature|phone|mobile|date)\b/.test(t)) return 'other';
  if (/\b(total|tot|grand|pcm|pcb|pcmb|aggregate|obtained)\b/.test(t)) return 'total';
  return null;
}
const subjectsIn = (label: string) => { const t = norm(label); return SUBJECTS.filter(([, re]) => re.test(t)).map(([c]) => c); };
const SUBWORD = /^(marks?|score|secured|obtained|max|maximum|out|of|no|number|rank|correct|wrong|right|attempted|blank|negative|neg|net|total|r|w|u|%|\d+)$/;
/** P, C, M or B alone, or with words such as "P Marks" or "C (60)". */
const letterOf = (label: string) => { const w = norm(label).split(' ').filter((x) => !SUBWORD.test(x)); return w.length === 1 ? LETTER[w[0]] : undefined; };
const isNumber = (s: string) => /^[-−–]?\d+(\.\d+)?$/.test(s.trim());
const ABSENT = /^(a|ab|abs|abst|absent|aa|a\.b\.?)$/i;
const isValue = (s: string) => isNumber(s) || ABSENT.test(s.trim()) || /^\d+(\.\d+)?\s*\/\s*\d+$/.test(s.trim());
/** One mark as printed, in standard form. A dash or NA is "no mark", never zero. Anything unclear is returned as it is. */
export function cleanMark(raw: string): string {
  const t = raw.trim().replace(/^[−–](?=\s*\d)/, '-').replace(/^-\s+(?=\d)/, '-');
  if (/^(-+|–+|—+|n\.?\/?a\.?)$/i.test(t)) return '';
  if (ABSENT.test(t)) return 'AB';
  const of = /^(-?\d+(?:\.\d+)?)\s*\/\s*\d+(?:\.\d+)?$/.exec(t), n = of ? of[1] : t;
  return /^-?\d+(\.\d+)?$/.test(n) ? String(Number(n)) : t;
}
const MONTH = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const iso = (y: number, m: number, d: number) => { if (y < 100) y += 2000; const t = new Date(Date.UTC(y, m - 1, d)); return y >= 2000 && y < 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null; };
const DATE = /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b|\b(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4}|\d{2})\b|\b(\d{1,2})\s*(?:st|nd|rd|th)?[\s,.-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,.'-]*(\d{4}|\d{2})\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s.]*(\d{1,2})(?:st|nd|rd|th)?[\s,]+(\d{4})\b/gi;
/** Dates in Indian order (day first). Lines that say "date" or "held" come first; printing dates and birth dates are left out. */
export function findDates(lines: string[]): string[] {
  const hits: { d: string; w: number }[] = [];
  lines.forEach((l, i) => { for (const m of l.replace(/_/g, ' ').matchAll(DATE)) {
    const before = l.slice(Math.max(0, m.index - 30), m.index);
    if (/print|generat|download|publish|birth|dob/i.test(before)) continue;
    const d = m[1] ? iso(+m[1], +m[2], +m[3]) : m[4] ? iso(+m[6], +m[5], +m[4]) ?? iso(+m[6], +m[4], +m[5]) : m[7] ? iso(+m[9], MONTH.indexOf(m[8].toLowerCase()) + 1, +m[7]) : iso(+m[12], MONTH.indexOf(m[10].toLowerCase()) + 1, +m[11]);
    if (d) hits.push({ d, w: (/date|held|conducted|exam on|test on/i.test(before) ? 1000 : 0) - i });
  } });
  return [...new Set(hits.sort((a, b) => b.w - a.w).map((h) => h.d))];
}
const TITLE = /\b(test|exam|examination|mock|preparatory|assessment|quiz|neet|jee|k?cet|term|annual|unit|weekly|monthly)\b/i;
const DATEWORDS = /(^(exam|test) date|\bdate of (the )?(exam|test)|\b(date|held on|conducted on|printed on|generated on|dated|dt))\b\s*[:.-]*\s*$/gi;
function findTitle(lines: string[]) {
  for (const l of lines) {
    if (!TITLE.test(l)) continue;
    const part = l.replace(DATE, '\u0001').split(/\s*(?:\u0001|\||—)\s*/).map((x) => x.replace(DATEWORDS, ' ').replace(/[\s,:;–-]+$/, '').replace(/^[\s,:;–-]+/, '').replace(/\s+/g, ' ').slice(0, 120)).find((x) => TITLE.test(x));
    if (part) return part;
  }
  return null;
}
const findExam = (text: string) => /\bneet\b/i.test(text) ? 'NEET' : /\bjee\b/i.test(text) ? 'JEE_MAIN' : /\bk?-?cet\b/i.test(text) ? 'KCET' : /\b(board|puc annual|preparatory|annual)\b/i.test(text) ? 'BOARD' : null;
const SUMMARY = /^(class |section )?(average|avg|mean|highest|lowest|topper|total students|total|present|absent|appeared|pass|passed|fail|failed|no of|number of|signature|principal|note|max|maximum|min|minimum|page)\b/;
const MAXROW = /^(max|maximum|out of|full marks|m m|mm)\b/;
const words = (s: string) => norm(s).split(' ').filter(Boolean);

function headingScore(cells: string[]) {
  const letters = cells.filter((c) => letterOf(c)).length, filled = cells.filter((c) => c.trim());
  const roles = new Set(filled.map(roleOf)), subs = new Set(filled.flatMap((c) => { const x = subjectsIn(c); return x.length === 1 ? x : []; })).size + (letters >= 2 ? letters : 0);
  const who = roles.has('roll') || roles.has('name');
  return (who && filled.length >= 2) || subs >= 2 ? subs + (roles.has('roll') ? 2 : 0) + (roles.has('name') ? 2 : 0) + (roles.has('total') ? 1 : 0) + (roles.has('sl') ? 1 : 0) : 0;
}
/** From rows of text (a CSV, an Excel sheet, or a PDF already laid out in columns) to a sheet. */
export function analyse(raw: string[][], context: { above?: string[]; below?: string[]; file?: string; skipped?: string[] } = {}): Sheet {
  const width = Math.max(0, ...raw.map((r) => r.length)), grid = raw.map((r) => Array.from({ length: width }, (_, i) => (r[i] ?? '').trim()));
  let h = -1, best = 1;
  grid.slice(0, 60).forEach((r, i) => { const x = headingScore(r); if (x > best) { best = x; h = i; } });
  const headed = h >= 0, skipped = [...(context.skipped ?? [])], joined = (r: string[]) => r.filter(Boolean).filter((c, i, a) => c !== a[i - 1]).join(' ');
  const above = [...(context.above ?? []), ...grid.slice(0, Math.max(0, h)).map(joined)], maxes: (number | null)[] = Array(width).fill(null);
  const file = (context.file ?? '').replace(/\.[a-z]+$/i, '').replace(/[_]+/g, ' ');
  let labels = headed ? [...grid[h]] : Array<string>(width).fill(''), from = h + 1;
  // Second heading lines ("Marks | Rank") and a row of maximum marks may follow the heading
  for (; headed && from < grid.length; from++) {
    const r = grid[from], filled = r.filter(Boolean), first = norm(filled[0] ?? '');
    if (!filled.length) continue;
    if (MAXROW.test(first) || filled.every((c) => /^[([]\s*\d+\s*[)\]]$/.test(c))) { r.forEach((c, i) => { const m = /^\W*(\d+(?:\.\d+)?)\W*$/.exec(c); if (m) maxes[i] = Number(m[1]); }); continue; }
    if (filled.some(isNumber) || !filled.every((c) => words(c).every((w) => SUBWORD.test(w)) || grid[h].includes(c) || roleOf(c) || subjectsIn(c).length)) break;
    let group = '';
    labels = labels.map((l, i) => { if (l) group = l; const own = l || (subjectsIn(group).length && r[i] ? group : ''); return own === r[i] ? own : `${own} ${r[i]}`.trim(); });
  }
  const letters = new Set(labels.map(letterOf).filter(Boolean)).size >= 2;
  const roles = labels.map((l) => (subjectsIn(l).length || (letters && letterOf(l)) ? null : roleOf(l)));
  const col = (r: Role) => { const i = roles.indexOf(r); return i < 0 ? null : i; };
  const roll = col('roll'), name = col('name'), rows: SheetRow[] = [], key = headed ? grid[h].join('|') : '';
  for (let i = from; i < grid.length; i++) {
    const r = grid[i], filled = r.filter(Boolean);
    if (!filled.length || r.join('|') === key) continue;
    const label = norm([roll, name].flatMap((c) => (c != null && r[c] ? [r[c]] : []))[0] ?? filled[0]);
    if (headed && ((SUMMARY.test(label) && !(roll != null && /\d/.test(r[roll]))) || filled.length < 2 || (headingScore(r) >= best && best > 2))) { if (headingScore(r) < best) skipped.push(joined(r)); continue; }
    rows.push({ line: i + 1, cells: r });
  }
  // One column for each subject. Two equally likely columns are left for a person to choose between
  const find = (code: string) => {
    const all = labels.flatMap((l, i) => { const s = subjectsIn(l); return (s.length === 1 && s[0] === code) || (letters && letterOf(l) === code) ? [i] : []; }), plain = all.filter((i) => !PART.test(norm(labels[i]))), main = plain.filter((i) => MAIN.test(norm(labels[i])));
    return plain.length === 1 ? plain[0] : main.length === 1 ? main[0] : null;
  };
  const maxOf = (i: number) => maxes[i] ?? (Number(/[([/]\s*(?:max\.?|out of|m)?\s*[:.]?\s*(\d{2,3})\s*[)\]]?\s*$|(?:max\.?|out of)\D{0,10}(\d{2,3})/i.exec(labels[i])?.slice(1).find(Boolean)) || null) ?? (() => { const all = rows.map((r) => /^\S+\s*\/\s*(\d+)$/.exec(r.cells[i])?.[1]).filter(Boolean); return all.length && new Set(all).size === 1 ? Number(all[0]) : null; })();
  const subjects: Sheet['subjects'] = [];
  for (const code of ['PHY', 'CHE', 'MAT', 'BIO', 'CSC', 'LN1', 'LN2']) { const i = find(code); if (i != null) subjects.push({ code, col: i, max: maxOf(i) }); }
  const bot = find('BOT'), zoo = find('ZOO');
  if (bot != null && zoo != null) {
    // NEET sheets often print Biology as two halves
    for (const r of rows) { const a = cleanMark(r.cells[bot]), b = cleanMark(r.cells[zoo]); r.cells.push(isNumber(a) && isNumber(b) ? String(Math.round((Number(a) + Number(b)) * 100) / 100) : a === b ? a : `${a || '?'} + ${b || '?'}`); }
    const [x, y] = [maxOf(bot), maxOf(zoo)];
    labels.push(`${labels[bot]} + ${labels[zoo]}`);
    if (!subjects.some((s) => s.code === 'BIO')) subjects.push({ code: 'BIO', col: labels.length - 1, max: x && y ? x + y : null });
  }
  const title = findTitle(above) ?? (TITLE.test(file) ? findTitle([file]) : null), single = subjectsIn(above.join(' '));
  if (!subjects.length && single.length === 1) {
    // "Physics unit test" with one column called Marks
    const marks = labels.flatMap((l, i) => (/^(marks?|score)\b/.test(norm(l)) && !PART.test(norm(l)) ? [i] : [])), i = marks.length === 1 ? marks[0] : marks.length ? null : col('total');
    if (i != null) subjects.push({ code: single[0] === 'BOT' || single[0] === 'ZOO' ? 'BIO' : single[0], col: i, max: maxOf(i) });
  }
  const columns = labels.map((l, i) => ({ label: l || `Column ${i + 1}`, samples: rows.map((r) => r.cells[i]).filter(Boolean).slice(0, 3) }));
  const around = [...above, ...(context.below ?? []), ...skipped];
  return { title, dates: findDates([...around, file]), exam: findExam(`${above.join(' ')} ${file}`), columns, rows, skipped, headed, roll, name, section: col('section'), total: subjects.some((s) => s.col === col('total')) ? null : col('total'), subjects };
}

/** A word on a PDF page. y grows downwards. */
export type Word = { t: string; x0: number; x1: number; y: number; h: number };
type Line = { page: number; y: number; h: number; words: Word[] };
function toLines(pages: Word[][]): Line[] {
  return pages.flatMap((list, page) => {
    const out: Line[] = [];
    for (const w of [...list].sort((a, b) => a.y - b.y || a.x0 - b.x0)) { const l = out.at(-1); if (l && Math.abs(w.y - l.y) <= 0.45 * Math.min(w.h, l.h)) l.words.push(w); else out.push({ page, y: w.y, h: w.h, words: [w] }); }
    for (const l of out) {
      l.words.sort((a, b) => a.x0 - b.x0);
      // Some PDFs store every letter on its own
      l.words = l.words.reduce<Word[]>((a, w) => { const p = a.at(-1); if (p && w.x0 - p.x1 < 0.12 * w.h) { p.t += w.t; p.x1 = Math.max(p.x1, w.x1); } else a.push({ ...w }); return a; }, []);
    }
    return out;
  });
}
const text = (l: Line) => l.words.map((w) => w.t).join(' ');
/** Headings as printed: words close together form one cell, except where a new kind of column begins. */
const kind = (t: string) => subjectsIn(t)[0] ?? letterOf(t) ?? (['roll', 'name', 'section', 'total'].includes(roleOf(t) ?? '') ? roleOf(t) : null);
type Span = { x0: number; x1: number; words: Word[] };
const ofMax = (t: string) => /^\/\d+$/.test(t);
function headCells(l: Line): Span[] {
  const out: Span[] = [];
  for (const w of l.words) {
    const p = out.at(-1), had = p?.words.map((x) => x.t).join(' ') ?? '', k = kind(w.t), pk = kind(had), role = roleOf(w.t), subject = subjectsIn(had).length || letterOf(had);
    // A new column begins at the next subject, and at the next heading such as Total, Rank or Result
    const next = k && SUBJECT_CODES.has(k) ? /[a-z]/.test(norm(had)) && k !== (subjectsIn(had)[0] ?? letterOf(had)) || words(had).some((x) => SUBWORD.test(x) && subject) : k && pk ? k !== pk : role && role !== 'sl' && !subject && roleOf(had) && (role !== roleOf(had) || role === 'other');
    const own = p && subject && (/^(rank|result|percentage|percentile|%)$/.test(norm(w.t)) || w.t === '%' || (role === 'total' && w.x0 - p.x1 > 0.4 * w.h));
    if (p && (ofMax(w.t) || (w.x0 - p.x1 < 0.65 * w.h && !next && !own))) { p.words.push(w); p.x1 = w.x1; } else out.push({ x0: w.x0, x1: w.x1, words: [w] });
  }
  return out;
}
/** Puts the words of a PDF back into the columns they were printed in, then reads the table. */
export function analysePdf(pages: Word[][], file?: string, list = false): Sheet {
  // A list of students has few numbers in a row: one roll number is enough
  const least = list ? 1 : 2;
  const lines = toLines(pages);
  let h = -1, best = 1;
  lines.forEach((l, i) => { const x = headingScore(headCells(l).map((c) => c.words.map((w) => w.t).join(' '))); if (x > best) { best = x; h = i; } });
  const body = lines.slice(h + 1), values = (l: Line) => l.words.filter((w) => (list ? /\d/.test(w.t) : isValue(w.t))).length, noise = /\b(page \d|average|highest|lowest|total students|note|signature|printed|generated|maximum|max)\b/i;
  const counts = body.filter((l) => !noise.test(text(l))).map(values).filter((n) => n >= least).sort((a, b) => a - b), usual = counts[Math.floor(counts.length / 2)] ?? 0;
  if (!usual) return analyse([], { above: lines.map(text), file });
  const good = body.filter((l) => values(l) >= Math.max(least, 0.6 * usual) && !noise.test(text(l)));
  // Columns are the clear vertical gaps that no row crosses
  let cols: { x0: number; x1: number; head: Span[] }[] = [];
  for (const w of good.flatMap((l) => l.words).sort((a, b) => a.x0 - b.x0)) { const c = cols.at(-1); if (c && w.x0 - c.x1 < 1.5) c.x1 = Math.max(c.x1, w.x1); else cols.push({ x0: w.x0, x1: w.x1, head: [] }); }
  const over = (a: { x0: number; x1: number }, b: { x0: number; x1: number }) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), mid = (a: { x0: number; x1: number }) => (a.x0 + a.x1) / 2;
  const pickCol = (w: { x0: number; x1: number }) => cols.reduce((b, c, i) => { const o = over(w, c); return o > b.o ? { o, i } : b; }, { o: -Infinity, i: 0 });
  // The heading may take several lines: "Roll / Number", or subjects above "Marks | Rank"
  const cellText = (c: Span) => c.words.map((w) => w.t).join(' '), bracket = (t: string) => /^[([{]\D*(\d+)\D*[)\]}]$/.exec(t);
  const maxRow = (l: Line) => MAXROW.test(norm(text(l)));
  const headish = (l: Line) => maxRow(l) || headCells(l).every((c) => kind(cellText(c)) || roleOf(cellText(c)) || norm(cellText(c)) === 'grand' || c.words.every((w) => bracket(w.t) || words(w.t).every((x) => SUBWORD.test(x) && !/\d/.test(x))));
  const band: Line[] = [];
  let end = h + 1;
  if (h >= 0) {
    band.push(lines[h]);
    for (let i = h - 1; i >= 0 && lines[i].page === lines[h].page && lines[i + 1].y - lines[i].y < 2.2 * lines[h].h && headish(lines[i]) && !TITLE.test(text(lines[i])); i--) { band.unshift(lines[i]); h = i; }
    for (; end < lines.length && lines[end].page === band[0].page && lines[end].y - lines[end - 1].y < 4 * lines[end].h && headish(lines[end]); end++) band.push(lines[end]);
  }
  const grouped = band.find((l) => { const t = l.words.map((w) => norm(w.t)).filter((x) => SUBWORD.test(x) && !/\d/.test(x) && x !== 'no'); return new Set(t).size < t.length && !l.words.some((w) => subjectsIn(w.t).length); });
  const limits = band.flatMap((l) => l.words.flatMap((w) => { const m = bracket(w.t) ?? (maxRow(l) ? /^(\d+)$/.exec(w.t) : null); return m ? [{ w, n: m[1] }] : []; }));
  let cells = band.filter((l) => !maxRow(l)).flatMap((l) => headCells({ ...l, words: l.words.filter((w) => !bracket(w.t)) }));
  const groups = grouped ? cells.filter((c) => subjectsIn(cellText(c)).length) : [];
  cells = cells.filter((c) => !groups.includes(c));
  const place = () => {
    cols.forEach((c) => { c.head = []; });
    if (band.filter((l) => !maxRow(l) && !l.words.every((w) => bracket(w.t))).length === 1) {
      // One line of headings: they stand in the same order as the columns, so match them in order at the least total distance
      const n = cells.length, m = cols.length, far = (a: Span, b: { x0: number; x1: number }) => Math.max(0, -over(a, b)) * 2 + Math.abs(mid(a) - mid(b)) * 0.3, cost = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i && j ? Infinity : i * 90 + j * 45)));
      for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) cost[i][j] = Math.min(cost[i - 1][j - 1] + far(cells[i - 1], cols[j - 1]), cost[i - 1][j] + 90, cost[i][j - 1] + 45);
      const rest: Span[] = [];
      for (let i = n, j = m; i > 0;) { if (j && cost[i][j] === cost[i - 1][j - 1] + far(cells[i - 1], cols[j - 1])) cols[--j].head.push(cells[--i]); else if (j && cost[i][j] === cost[i][j - 1] + 45) j--; else rest.unshift(cells[--i]); }
      // What is left over shares a column with its neighbour
      return rest.filter((c) => { const b = pickCol(c); if (b.o > 0) cols[b.i].head.push(c); return b.o <= 0; });
    }
    const left: Span[] = [];
    for (const c of cells) { const b = pickCol(c); if (b.o > 0) cols[b.i].head.push(c); else left.push(c); }
    return left;
  };
  let left = place();
  // Two headings over one block of text (a long name ran into the next column): cut where the fewest words cross
  for (let i = 0; i < cols.length && cols.length < 80; i++) {
    const c = cols[i], ks = c.head.filter((x) => kind(cellText(x))).sort((a, b) => a.x0 - b.x0);
    if (ks.length < 2 || kind(cellText(ks[0])) === kind(cellText(ks[1])) || over(ks[0], ks[1]) > 0) continue;
    const a = mid(ks[0]), b = mid(ks[1]), all = good.flatMap((l) => l.words).filter((w) => w.x1 > c.x0 && w.x0 < c.x1), centre = (ks[0].x1 + ks[1].x0) / 2;
    let cut = centre, least = Infinity;
    for (let x = a; x <= b; x += 0.5) { const n = all.filter((w) => w.x0 < x && w.x1 > x).length + Math.abs(x - centre) / 1000; if (n < least) { least = n; cut = x; } }
    cols.splice(i, 1, { x0: c.x0, x1: cut - 0.1, head: [] }, { x0: cut + 0.1, x1: c.x1, head: [] });
    left = place(); i--;
  }
  // A heading beside its numbers, or above a column that is empty for everyone
  for (const c of left) {
    const before = cols.filter((x) => x.head.length && mid(x.head[0]) < mid(c)).at(-1), after = cols.find((x) => x.head.length && mid(x.head[0]) > mid(c));
    const free = cols.filter((x) => !x.head.length && (!before || x.x0 > before.x0) && (!after || x.x1 < after.x1)).sort((p, q) => Math.abs(mid(p) - mid(c)) - Math.abs(mid(q) - mid(c)))[0];
    if (free) free.head.push(c); else { cols.push({ x0: c.x0, x1: c.x1, head: [c] }); cols.sort((p, q) => p.x0 - q.x0); }
  }
  // A gap inside names is not a column
  if (band.length) for (let i = 1; i < cols.length; i++) {
    const c = cols[i], p = cols[i - 1], inside = good.flatMap((l) => l.words.filter((w) => over(w, c) > 0));
    if (!c.head.length && inside.length && !inside.some((w) => isNumber(w.t) || /^ab/i.test(w.t))) { p.x1 = c.x1; cols.splice(i--, 1); }
  }
  for (let i = 0; i + 1 < cols.length; i++) {
    const c = cols[i], next = cols[i + 1].head.map(cellText).join(' '), inside = good.flatMap((l) => l.words.filter((w) => over(w, c) > 0));
    if (band.length && !c.head.length && roleOf(next) === 'name' && inside.length && !inside.some((w) => /\d/.test(w.t))) { cols[i + 1].x0 = c.x0; cols.splice(i--, 1); }
  }
  const labels = cols.map((c) => {
    const own = [...c.head].sort((a, b) => a.words[0].y - b.words[0].y || a.x0 - b.x0).map(cellText).join(' ');
    const g = groups.length && own && !kind(own) && words(own).every((w) => SUBWORD.test(w)) ? [...groups].sort((a, b) => Math.abs(mid(a) - mid(c)) - Math.abs(mid(b) - mid(c)))[0] : null;
    return g ? `${cellText(g)} ${own}` : own;
  });
  const toRow = (l: Line) => { const r = cols.map(() => [] as string[]); for (const w of l.words) r[pickCol(w).i].push(w.t); return r.map((x) => x.join(' ')); };
  const maxes = cols.map(() => '');
  for (const { w, n } of limits) maxes[pickCol(w).i] = `(${n})`;
  const maxLines = limits.length ? [maxes] : [];
  const isText = (i: number) => { const r = roleOf(labels[i]); return r === 'name' || r === 'section'; }, rollCol = labels.findIndex((l) => roleOf(l) === 'roll'), nameCol = labels.findIndex((l) => roleOf(l) === 'name');
  const table: { l: Line; r: string[] }[] = [], loose: Line[] = [], skipped: string[] = [], headText = new Set(band.map((l) => norm(text(l))));
  for (const l of lines.slice(end)) {
    if (headText.has(norm(text(l)))) continue;
    const r = toRow(l);
    if (values(l) >= Math.max(least, 0.6 * usual) || (rollCol >= 0 && /\d/.test(r[rollCol]) && (nameCol < 0 || r[nameCol]) && !/[:]/.test(r[rollCol]))) table.push({ l, r }); else loose.push(l);
  }
  // A name printed on two or three lines belongs to the nearest row
  const extra = new Map<(typeof table)[number], Line[]>();
  for (const l of loose) {
    const r = toRow(l), near = table.filter((t) => t.l.page === l.page).sort((a, b) => Math.abs(a.l.y - l.y) - Math.abs(b.l.y - l.y))[0];
    if (near && Math.abs(near.l.y - l.y) < 1.7 * l.h && r.every((c, i) => !c || isText(i)) && !noise.test(text(l))) (extra.get(near) ?? extra.set(near, []).get(near)!).push(l); else skipped.push(text(l));
  }
  for (const [row, more] of extra) { const parts = [row.l, ...more].sort((a, b) => a.y - b.y).map(toRow); row.r = row.r.map((c, i) => (isText(i) ? parts.map((p) => p[i]).filter(Boolean).join(' ') : c)); }
  // A long name that touches the roll number
  for (const { r } of table) if (rollCol >= 0 && Math.abs(nameCol - rollCol) === 1) {
    const m = nameCol > rollCol ? /^(.*\d\S*)\s+(\D+)$/.exec(r[rollCol]) : null;
    if (m) { r[rollCol] = m[1]; r[nameCol] = `${m[2]} ${r[nameCol]}`.trim(); }
  }
  const above = lines.slice(0, Math.max(0, h)).map(text);
  return analyse([...(band.length ? [labels] : []), ...maxLines, ...table.map((t) => t.r)], { above, skipped, file });
}

/** The same roll number may be written 7, 07 or "PC 07". */
export const rollKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^0+(?=\d)/, '');
const nameWords = (s: string) => s.toLowerCase().replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean);
/** Names count as the same when a full word matches, so that initials and order do not matter. */
export const sameName = (a: string, b: string) => { const x = nameWords(a), y = new Set(nameWords(b)); return !x.length || !y.size || x.some((w) => w.length > 2 && y.has(w)) || x.join('') === [...y].join(''); };
export const nameKey = (s: string) => nameWords(s).sort().join(' ');

/** Columns that can hold marks: mostly numbers, and not the roll number, name, rank, total and so on. */
export function markColumns(sheet: Sheet): number[] {
  const list = sheet.columns.map((_, i) => i).filter((i) => {
    if ([sheet.roll, sheet.name, sheet.section, sheet.total].includes(i)) return false;
    const { label } = sheet.columns[i], given = sheet.rows.map((r) => cleanMark(r.cells[i] ?? '')).filter(Boolean);
    return given.length > 0 && given.filter((v) => isNumber(v) || v === 'AB').length >= given.length / 2 && (subjectsIn(label).length > 0 || roleOf(label) == null);
  });
  return [...new Set([...list, ...sheet.subjects.map((s) => s.col)])].sort((a, b) => a - b);
}
export type Person = { id: string; roll: string; name: string; section: string; section_id: string };
export type MarkCol = { key: string; label: string; code: string; col: number; max: number | null; min: number };
export type Match = { line: number; roll: string; name: string; student: Person | null; out: boolean; cells: string[]; problems: string[]; checks: string[]; status: 'present' | 'absent' | null };
export type Choices = { students?: Record<number, string>; out?: Record<number, boolean>; cells?: Record<string, string> };
/** Joins each row of the sheet to a student. A row that cannot be joined with certainty is a problem for a person to settle. */
export function matchRows(sheet: Sheet, people: Person[], cols: MarkCol[], choices: Choices = {}, teaches?: (section: string, code: string) => boolean): { rows: Match[]; totals: { agree: number; of: number } | null } {
  const group = (f: (p: Person) => string) => { const m = new Map<string, Person[]>(); for (const p of people) (m.get(f(p)) ?? m.set(f(p), []).get(f(p))!).push(p); return m; };
  const exact = group((p) => p.roll.trim().toLowerCase()), loose = group((p) => rollKey(p.roll)), names = group((p) => nameKey(p.name)), only = (x?: Person[]) => (x?.length === 1 ? x[0] : null);
  const sheetNames = new Map<string, number>(); if (sheet.name != null) for (const r of sheet.rows) { const k = nameKey(r.cells[sheet.name]); sheetNames.set(k, (sheetNames.get(k) ?? 0) + 1); }
  let agree = 0, of = 0;
  const rows = sheet.rows.map((r): Match & { off: string | null } => {
    const roll = sheet.roll == null ? '' : r.cells[sheet.roll], name = sheet.name == null ? '' : r.cells[sheet.name], problems: string[] = [], checks: string[] = [], chosen = choices.students?.[r.line];
    let student = chosen ? people.find((p) => p.id === chosen) ?? null : roll ? only(exact.get(roll.trim().toLowerCase())) ?? only(loose.get(rollKey(roll))) : null;
    const byName = name && sheetNames.get(nameKey(name)) === 1 ? only(names.get(nameKey(name))) : null;
    if (!chosen && student && name && !sameName(student.name, name)) { problems.push(`Roll number ${roll} is ${student.name} in the software, but ${name} in the file. Choose the right student.`); student = null; }
    else if (!student && byName) { student = byName; checks.push(roll ? `Roll number ${roll} was not found, so matched by name to roll number ${byName.roll}` : 'Matched by name'); }
    else if (!student) problems.push(roll || name ? 'Not found in the software' : 'No roll number or name');
    const cells = cols.map((c) => choices.cells?.[`${r.line}:${c.key}`] ?? cleanMark(r.cells[c.col] ?? '')), shut = cols.map((c) => !!student && !!teaches && !teaches(student.section_id, c.code));
    const mine = cells.filter((_, i) => !shut[i]), absent = mine.length > 0 && mine.every((c) => isAbsent(c) || !c) && mine.some(isAbsent), empty = mine.every((c) => !c);
    cells.forEach((v, i) => {
      const c = cols[i];
      if (shut[i]) { cells[i] = ''; return; }
      if (absent || empty) return;
      if (isAbsent(v)) { checks.push(`Absent for ${c.label}: saved as no mark, not as zero`); cells[i] = ''; }
      else if (!v) checks.push(`${c.label} is empty in the file: saved as no mark, not as zero`);
      else if (c.max == null ? !isNumber(v) : parseMark(v, c.max, c.min).error) problems.push(`${c.label}: ${isNumber(v) && c.max != null ? `${v} is ${Number(v) > c.max ? `more than the maximum ${c.max}` : 'too low'}` : `"${v}" is not a mark`}`);
    });
    if (empty && student) checks.push('No marks in the file, so nothing is saved for this student');
    // The printed total is a second witness for the marks
    let off: string | null = null;
    if (sheet.total != null && !absent && !empty && !shut.some(Boolean)) {
      const t = cleanMark(r.cells[sheet.total]), sum = cells.reduce((a, c) => a + (Number(c) || 0), 0);
      if (isNumber(t) && cells.every((c) => !c || isNumber(c))) { of++; if (Math.abs(Number(t) - sum) < 0.011) agree++; else off = `The marks add up to ${Math.round(sum * 100) / 100}, but the total in the file is ${t}`; }
    }
    return { line: r.line, roll, name, student, out: !!choices.out?.[r.line], cells, problems, checks, status: empty ? null : absent ? 'absent' : 'present', off };
  });
  const twice = new Map<string, number>(); for (const r of rows) if (r.student && !r.out) twice.set(r.student.id, (twice.get(r.student.id) ?? 0) + 1);
  for (const r of rows) {
    if (r.student && twice.get(r.student.id)! > 1 && !r.out) r.problems.push('This student is in the file more than once');
    if (r.off && agree >= of / 2) r.checks.push(r.off); // when most rows differ, the total covers something else
  }
  return { rows: rows.map(({ off: _, ...r }) => r), totals: of ? { agree, of } : null };
}
