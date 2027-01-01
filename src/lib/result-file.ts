import { getDocumentProxy } from 'unpdf';
import { analyse, analysePdf, type Sheet, type Word } from '../engine/result-sheet';
import { readSheets } from './sheet';

const SCAN = 'This PDF is a photo or a scan, so the numbers in it cannot be read exactly. Please use the Excel or CSV file, or a PDF saved directly from Excel, Word or the result software.';
const wide = (c: string) => (/[ilj.,:;'|! ()tfrI/\-[\]]/.test(c) ? 0.3 : /[mwMW%]/.test(c) ? 0.85 : /[A-Z]/.test(c) ? 0.68 : 0.54);
async function pdfWords(buf: ArrayBuffer): Promise<Word[][]> {
  const pdf = await getDocumentProxy(new Uint8Array(buf)).catch((e: Error) => { throw new Error(/password/i.test(`${e.name} ${e.message}`) ? 'This PDF is locked with a password. Save a copy without the password and try again.' : 'This PDF could not be opened. It may be damaged.'); });
  try {
    if (pdf.numPages > 60) throw new Error('Use a PDF of 60 pages or fewer.');
    const pages: Word[][] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n), view = page.getViewport({ scale: 1 }), out: Word[] = [];
      const content = await page.getTextContent();
      for (const it of content.items) {
        if (!('str' in it) || !it.str.trim()) continue;
        // Position on the page as it is seen, also when the page is turned sideways
        const [a, b, , , e, f] = it.transform as number[], [p, q, r, s, t, u] = view.transform as number[];
        const x = p * e + r * f + t, y = q * e + s * f + u, dx = p * a + r * b, dy = q * a + s * b;
        if (Math.abs(dy) > Math.abs(dx)) continue; // upright side notes and watermarks
        const h = it.height || Math.hypot(a, b), even = content.styles[it.fontName]?.fontFamily === 'monospace' || Math.abs(it.width / it.str.length / h - 0.6) < 0.003;
        // Where each word starts inside a longer piece of text: letters have different widths, except in typewriter fonts
        const at = [0]; for (const ch of it.str) at.push(at.at(-1)! + (even ? 1 : wide(ch)) * ch.length); const unit = it.width / at.at(-1)!;
        for (const m of it.str.matchAll(/\S+/g)) if (!/^[-=_*.]{3,}$/.test(m[0])) out.push({ t: m[0], x0: x + unit * at[[...it.str.slice(0, m.index)].length], x1: x + unit * at[[...it.str.slice(0, m.index + m[0].length)].length], y, h });
      }
      pages.push(out);
    }
    return pages;
  } finally { await pdf.cleanup(); }
}
/** A result sheet, or with list a list of students, from a PDF, Excel or CSV file. */
export async function readResultFile(file: File, list = false): Promise<Sheet> {
  if (!(file instanceof File) || !file.size) throw new Error('Choose a file first.');
  if (file.size > 3.5 * 1024 * 1024) throw new Error('The file must be 3.5 MB or smaller.');
  let sheet: Sheet;
  if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
    const pages = await pdfWords(await file.arrayBuffer());
    if (pages.reduce((a, p) => a + p.length, 0) < 10) throw new Error(SCAN);
    sheet = analysePdf(pages, file.name, list);
  } else {
    // A workbook may hold one sheet for each section; sheets with the same headings are joined
    const all = (await readSheets(file)).filter((s) => s.rows.length > 1).map((s) => ({ name: s.name, s: analyse(s.rows, { file: file.name }) })).filter((x) => x.s.rows.length);
    if (!all.length) throw new Error('No table was found in this file.');
    const first = all.find((x) => (list ? x.s.roll != null && x.s.name != null : x.s.subjects.length)) ?? all[0], same = (x: Sheet) => x.columns.map((c) => c.label).join('|') === first.s.columns.map((c) => c.label).join('|');
    sheet = first.s;
    for (const x of all) if (x !== first) { if (same(x.s)) sheet.rows.push(...x.s.rows); else sheet.skipped.push(`Sheet "${x.name}" has other headings and was not read`); }
  }
  if (!sheet.rows.length) throw new Error(list ? 'No list of students was found in this file.' : 'No table of marks was found in this file.');
  if (sheet.rows.length > 1000) throw new Error('Import at most 1,000 students at a time.');
  sheet.rows.forEach((r, i) => { r.line = i + 1; });
  return sheet;
}
