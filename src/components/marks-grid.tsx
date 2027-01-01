'use client';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { saveMarks } from '@/actions/tests';
import { isAbsent, parseAnswers, parseMark } from '@/engine/answers';

export type Col = { id: string; code?: string; label: string; group: string; max?: number; min?: number; questions?: { no: number; kind: 'mcq' | 'num' }[] };
export type GridRow = { id: string; roll: string; name: string; section: string; cells: string[] };
type Status = { kind: 'idle' | 'saving' | 'saved' | 'error'; text: string };

/** Problem with a cell, or null. */
export function cellProblem(value: string, col: Col): string | null {
  if (!value.trim() || isAbsent(value)) return null;
  return col.questions ? parseAnswers(value, col.questions).error : parseMark(value, col.max!, col.min).error;
}
export function toRow(id: string, cells: string[], cols: Col[]) {
  if (cells.some(isAbsent)) return { student: id, status: 'absent' as const };
  if (cells.every((c) => !c.trim())) return { student: id, status: null };
  const parts: Record<string, number | null> = {}, answers: Record<string, Record<string, string> | null> = {};
  cols.forEach((c, i) => { if (c.questions) answers[c.id] = cells[i].trim() ? parseAnswers(cells[i], c.questions).answers : null; else parts[c.id] = parseMark(cells[i], c.max!, c.min).value; });
  return { student: id, status: 'present' as const, parts, answers };
}

const Line = memo(function Line({ row, r, cols, cells }: { row: GridRow; r: number; cols: Col[]; cells: string[] }) {
  const absent = cells.some(isAbsent);
  return <tr className={absent ? 'text-soft' : ''}>
    <th scope="row" className="sticky left-0 z-[1] border-b border-line bg-surface px-3 py-0 text-left font-normal"><span className="flex items-center gap-3"><span className="w-12 shrink-0 truncate text-soft sm:w-16" title={row.roll}>{row.roll}</span><span className="w-28 truncate sm:w-auto sm:max-w-72" title={row.name}>{row.name}</span></span></th>
    {cols.map((c, i) => {
      const problem = cellProblem(cells[i], c), short = c.questions && cells[i].trim() && !absent && !problem ? parseAnswers(cells[i], c.questions).given : null;
      return <td key={c.id} className="border-b border-l border-line p-0" title={problem ?? undefined}><input data-r={r} data-c={i} value={cells[i]} readOnly={false} onChange={() => {}} aria-label={`${row.name}, ${c.label}`} aria-invalid={!!problem} autoComplete="off" spellCheck={false}
        className={`!min-h-10 !rounded-none !border-0 !bg-transparent !px-3 !py-0 focus-visible:!outline-offset-[-3px] ${c.questions ? 'min-w-[26rem] font-mono text-sm uppercase tracking-wider' : 'min-w-20 text-right tabular-nums'} ${problem ? '!bg-act-soft outline-2 -outline-offset-2 outline-bad' : ''}`} />
        {(problem || (short != null && short < c.questions!.length)) && <small className={`block px-2 pb-1 text-xs ${problem ? 'text-bad' : 'text-soft'}`}>{problem ?? `${short} of ${c.questions!.length}; the rest count as blank`}</small>}</td>;
    })}
    <td className="border-b border-l border-line px-3 text-sm whitespace-nowrap text-soft">{absent ? 'Absent' : cells.every((x) => !x.trim()) ? 'Not entered' : cells.some((x) => !x.trim()) ? 'Part entered' : <span className="text-good">✓ Entered</span>}</td>
  </tr>;
});

/** Spreadsheet-style entry: arrows, Enter, paste from Excel, undo and autosave. */
export function MarksGrid({ testId, cols, rows }: { testId: string; cols: Col[]; rows: GridRow[] }) {
  const [data, setData] = useState(() => rows.map((r) => r.cells));
  const [status, setStatus] = useState<Status>({ kind: 'idle', text: 'Changes save by themselves' });
  const live = useRef(data), dirty = useRef(new Set<number>()), undo = useRef<{ r: number; c: number; v: string }[][]>([]), typing = useRef('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined), busy = useRef(false), box = useRef<HTMLDivElement>(null);
  const save = useCallback(async () => {
    if (busy.current || !dirty.current.size) return;
    const ready = [...dirty.current].filter((r) => live.current[r].every((v, i) => !cellProblem(v, cols[i])));
    if (!ready.length) return setStatus({ kind: 'error', text: 'Fix the highlighted cells to save them' });
    busy.current = true; ready.forEach((r) => dirty.current.delete(r));
    setStatus({ kind: 'saving', text: 'Saving…' });
    const res = await saveMarks(testId, ready.map((r) => toRow(rows[r].id, live.current[r], cols))).catch(() => ({ error: 'No connection. Your entries are kept here and will be sent again.' } as { error?: string }));
    busy.current = false;
    if (res.error) { ready.forEach((r) => dirty.current.add(r)); setStatus({ kind: 'error', text: res.error }); if (res.error.startsWith('No connection')) timer.current = setTimeout(save, 5000); return; }
    if (dirty.current.size) { const stuck = [...dirty.current].every((r) => live.current[r].some((v, i) => cellProblem(v, cols[i]))); setStatus(stuck ? { kind: 'error', text: 'Saved, except the highlighted cells' } : { kind: 'saving', text: 'Saving…' }); if (!stuck) save(); }
    else setStatus({ kind: 'saved', text: `Saved at ${new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` });
  }, [cols, rows, testId]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current.size || busy.current) e.preventDefault(); };
    addEventListener('beforeunload', warn);
    return () => { removeEventListener('beforeunload', warn); clearTimeout(timer.current); save(); };
  }, [save]);
  const apply = useCallback((changes: { r: number; c: number; v: string }[], record = true, key = '') => {
    const next = [...live.current], back: typeof changes = [];
    for (const { r, c, v } of changes) {
      if (!next[r] || c >= cols.length || next[r][c] === v) continue;
      back.push({ r, c, v: next[r][c] });
      next[r] = next[r].map((x, i) => (i === c ? v : x)); dirty.current.add(r);
    }
    if (!back.length) return;
    // letters typed into one cell undo together
    if (record && !(key && key === typing.current)) { undo.current.push(back); if (undo.current.length > 200) undo.current.shift(); }
    typing.current = key;
    live.current = next; setData(next);
    clearTimeout(timer.current); timer.current = setTimeout(save, 900);
    setStatus({ kind: 'saving', text: 'Not saved yet…' });
  }, [cols.length, save]);
  const focus = (r: number, c: number) => { const el = box.current?.querySelector<HTMLInputElement>(`input[data-r="${r}"][data-c="${c}"]`); if (el) { el.focus(); el.select(); } };
  const at = (e: React.SyntheticEvent) => { const t = e.target as HTMLInputElement; return t.dataset?.r != null ? { t, r: Number(t.dataset.r), c: Number(t.dataset.c) } : null; };
  const problems = data.reduce((n, row) => n + row.filter((v, i) => cellProblem(v, cols[i])).length, 0);
  const done = data.filter((r) => r.some((v) => v.trim())).length;
  return <div>
    <div className="sticky top-0 z-[3] flex flex-wrap items-center justify-between gap-3 border-b border-line bg-paper py-2"><p><strong>{done}</strong> of {rows.length} students entered{problems > 0 && <span className="text-bad"> · {problems} cell{problems > 1 ? 's' : ''} to fix</span>}</p><div className="flex items-center gap-3"><span role="status" className={status.kind === 'error' ? 'text-bad' : 'text-soft'}>{status.text}</span><button className="btn btn-sm" onClick={() => { const b = undo.current.pop(); typing.current = ''; if (b) apply(b, false); }}>Undo</button></div></div>
    <div ref={box} className="max-h-[72vh] overflow-auto border border-line bg-surface"
      onInput={(e) => { const p = at(e); if (p) apply([{ r: p.r, c: p.c, v: p.t.value }], true, `${p.r}:${p.c}`); }}
      onFocus={(e) => { typing.current = ''; at(e)?.t.select(); }}
      onPaste={(e) => {
        const p = at(e), text = e.clipboardData.getData('text');
        if (!p || !/[\t\n]/.test(text.trim())) return;
        e.preventDefault(); typing.current = '';
        apply(text.replace(/\r/g, '').replace(/\n$/, '').split('\n').flatMap((l, i) => l.split('\t').map((v, j) => ({ r: p.r + i, c: p.c + j, v: v.trim() }))));
      }}
      onKeyDown={(e) => {
        const p = at(e); if (!p) return;
        const edge = (end: boolean) => p.t.selectionStart === p.t.selectionEnd ? p.t.selectionStart === (end ? p.t.value.length : 0) : true;
        const go = (r: number, c: number) => { e.preventDefault(); focus(r, c); };
        if (e.key === 'Enter') go(p.r + (e.shiftKey ? -1 : 1), p.c);
        else if (e.key === 'ArrowDown') go(p.r + 1, p.c); else if (e.key === 'ArrowUp') go(p.r - 1, p.c);
        else if (e.key === 'ArrowRight' && edge(true)) go(p.r, p.c + 1); else if (e.key === 'ArrowLeft' && edge(false)) go(p.r, p.c - 1);
        else if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); const b = undo.current.pop(); typing.current = ''; if (b) apply(b, false); }
      }}>
      <table className="w-full border-separate border-spacing-0"><thead className="sticky top-0 z-[2] bg-sunk text-sm"><tr><th className="sticky left-0 z-[2] bg-sunk px-3 py-2 text-left align-bottom">Student</th>{cols.map((c) => <th key={c.id} className={`border-l border-line px-3 py-2 align-bottom font-semibold ${c.questions ? 'text-left' : 'text-right'}`}>{c.label !== c.group && <span className="block text-xs font-normal text-soft">{c.group}</span>}{c.label}<span className="block font-normal text-soft">{c.questions ? `${c.questions.length} answers` : `out of ${c.max}`}</span></th>)}<th className="w-32 border-l border-line px-3 py-2 text-left align-bottom">Status</th></tr></thead>
        <tbody>{rows.map((r, i) => <Line key={r.id} row={r} r={i} cols={cols} cells={data[i]} />)}</tbody></table>
    </div>
  </div>;
}
