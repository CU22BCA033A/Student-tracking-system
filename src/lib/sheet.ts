import ExcelJS from 'exceljs';
/** Every sheet of an .xlsx, or a CSV/TSV, as rows of text. */
export async function readSheets(file: File): Promise<{ name: string; rows: string[][] }[]> {
  if (file.size > 3.5 * 1024 * 1024) throw new Error('The file must be 3.5 MB or smaller.');
  const buf = await file.arrayBuffer();
  if (/\.(csv|tsv|txt)$/i.test(file.name)) return [{ name: file.name, rows: parseDelimited(new TextDecoder().decode(buf)).filter((r) => r.some((c) => c.trim())) }];
  if (!/\.xlsx$/i.test(file.name)) throw new Error('This kind of file cannot be read. Use Excel (.xlsx) or CSV. Older .xls files must be saved as .xlsx first.');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf).catch(() => { throw new Error('This Excel file could not be read. Save it again as .xlsx or CSV.'); });
  return wb.worksheets.filter((w) => w.state === 'visible').map((w) => {
    const rows: string[][] = [];
    w.eachRow({ includeEmpty: false }, (r) => {
      const row: string[] = [];
      for (let i = 1; i <= Math.min(r.cellCount, 400); i++) {
        const v = r.getCell(i).value;
        row.push(v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === 'object' && v && 'result' in v ? (v.result as unknown) instanceof Date ? (v.result as unknown as Date).toISOString().slice(0, 10) : String(v.result ?? '') : r.getCell(i).text?.trim() ?? '');
      }
      if (row.some((c) => c.trim())) rows.push(row);
    });
    return { name: w.name, rows };
  });
}
/** The first sheet only, with its heading row first. */
export async function readSheet(file: File): Promise<string[][]> {
  const rows = (await readSheets(file))[0]?.rows ?? [];
  if (rows.length < 2) throw new Error('The file needs a heading row and at least one row below it.');
  if (rows.length > 1001) throw new Error('Import at most 1,000 rows at a time.');
  return rows;
}
export function parseDelimited(text: string): string[][] {
  text = text.replace(/^\uFEFF/, '');
  const first = text.split('\n', 1)[0];
  const sep = first.includes('\t') ? '\t' : first.split(';').length > first.split(',').length ? ';' : ',';
  const rows: string[][] = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { rows.at(-1)!.push(cell.trim()); cell = ''; }
    else if (c === '\n') { rows.at(-1)!.push(cell.trim()); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1)!.push(cell.trim());
  return rows;
}
/** Stops a cell from being run as a formula when the file is opened. */
export const safeCell = (v: unknown) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
export async function toXlsx(sheets: { name: string; rows: unknown[][] }[], title: string): Promise<Uint8Array<ArrayBuffer>> {
  const wb = new ExcelJS.Workbook();
  wb.title = title;
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
    s.rows.forEach((r) => ws.addRow(r.map(safeCell)));
    ws.columns.forEach((c, i) => { c.width = i < 2 ? 24 : 14; });
    const head = s.rows.findIndex((r) => r[0] === 'Roll number') + 1;
    if (head) { ws.getRow(head).font = { bold: true }; ws.views = [{ state: 'frozen', ySplit: head }]; }
  }
  return new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer);
}
