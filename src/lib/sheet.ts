import ExcelJS from 'exceljs';
/** Reads the first sheet of an .xlsx, or a CSV/TSV, as rows of text. */
export async function readSheet(file: File): Promise<string[][]> {
  if (file.size > 3 * 1024 * 1024) throw new Error('The file must be 3 MB or smaller.');
  const buf = await file.arrayBuffer();
  let rows: string[][];
  if (/\.xlsx$/i.test(file.name)) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf).catch(() => { throw new Error('This Excel file could not be read. Save it again as .xlsx or CSV.'); });
    rows = [];
    wb.worksheets[0]?.eachRow({ includeEmpty: false }, (r) => {
      const row: string[] = [];
      for (let i = 1; i <= Math.min(r.cellCount, 400); i++) {
        const v = r.getCell(i).value;
        row.push(v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === 'object' && v && 'result' in v ? String(v.result ?? '') : r.getCell(i).text?.trim() ?? '');
      }
      rows.push(row);
    });
  } else if (/\.(csv|tsv|txt)$/i.test(file.name)) rows = parseDelimited(new TextDecoder().decode(buf));
  else throw new Error('Use an .xlsx or .csv file. Older .xls files must be saved as .xlsx first.');
  rows = rows.filter((r) => r.some((c) => c.trim()));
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
