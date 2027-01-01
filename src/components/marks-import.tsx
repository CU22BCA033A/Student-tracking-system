'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { saveMarks } from '@/actions/tests';
import { readResult } from '@/actions/results';
import { cleanMark, nameKey, rollKey, sameName } from '@/engine/result-sheet';
import { isAbsent } from '@/engine/answers';
import { cellProblem, toRow, type Col, type GridRow } from './marks-grid';

/** File → match columns → see every problem → save all rows or none. */
export function MarksImport({ testId, cols, rows }: { testId: string; cols: Col[]; rows: GridRow[] }) {
  const [table, setTable] = useState<string[][]>(), [map, setMap] = useState<Record<string, string>>({}), [msg, setMsg] = useState<{ bad?: boolean; text: string }>(), [busy, setBusy] = useState(false);
  const router = useRouter();
  const memory = `abhyasa-map:${cols.map((c) => c.label).join('|')}`;
  const head = table?.[0] ?? [];
  const qCols = useMemo(() => new Map(head.flatMap((h, i) => { const m = /^(?:q|question|ans(?:wer)?)?[ ._-]*(\d{1,3})$/i.exec(h); return m ? [[Number(m[1]), i] as const] : []; })), [head]);
  async function choose(file?: File) {
    if (!file) return;
    setBusy(true); setMsg(undefined); setTable(undefined);
    const f = new FormData(); f.set('file', file);
    const res = await readResult(f).catch(() => ({ error: 'The file could not be sent. Check your connection.', data: undefined }));
    setBusy(false);
    if (!res.data) return setMsg({ bad: true, text: res.error ?? 'The file could not be read.' });
    const s = res.data, seen = new Map<string, number>(), h = s.columns.map((c) => { const n = (seen.get(c.label) ?? 0) + 1; seen.set(c.label, n); return n > 1 ? `${c.label} (${n})` : c.label; });
    let saved: Record<string, string> = {};
    try { saved = JSON.parse(localStorage.getItem(memory) ?? '{}'); } catch { /* a damaged saved mapping is ignored */ }
    const guess: Record<string, string> = { roll: s.roll == null ? '' : h[s.roll], name: s.name == null ? '' : h[s.name] };
    for (const c of cols) guess[c.id] = h.find((x) => x.toLowerCase() === c.label.toLowerCase()) ?? (c.questions || cols.filter((x) => x.code === c.code).length === 1 ? h[s.subjects.find((x) => x.code === (c.code ?? c.id))?.col ?? -1] : undefined) ?? '';
    for (const [k, v] of Object.entries(saved)) if (h.includes(v) || v === '#questions') guess[k] = v;
    const numbered = h.filter((x) => /^(?:q|question|ans(?:wer)?)?[ ._-]*\d{1,3}$/i.test(x)).length;
    if (cols[0]?.questions && numbered >= 5) for (const c of cols) if (!guess[c.id]) guess[c.id] = '#questions';
    setMap(guess); setTable([h, ...s.rows.map((r) => r.cells)]);
  }
  // On a slow connection a file can be chosen before this page is ready; pick it up then
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { void choose(input.current?.files?.[0]); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const used = cols.filter((c) => map[c.id]);
  const byRoll = useMemo(() => { const m = new Map<string, GridRow | null>(); for (const r of rows) m.set(rollKey(r.roll), m.has(rollKey(r.roll)) ? null : r); for (const r of rows) m.set(`=${r.roll.toLowerCase()}`, r); return m; }, [rows]);
  const checked = useMemo(() => {
    if (!table || !map.roll) return [];
    const ri = head.indexOf(map.roll), seen = new Set<string>();
    return table.slice(1).map((line, i) => {
      const roll = (line[ri] ?? '').trim(), who = byRoll.get(`=${roll.toLowerCase()}`) ?? byRoll.get(rollKey(roll)) ?? undefined, name = map.name ? line[head.indexOf(map.name)] ?? '' : '';
      const problems: string[] = [];
      if (!who) problems.push(roll ? 'No student with this roll number in this test' : 'Roll number is empty');
      if (who && name && nameKey(name) && !sameName(who.name, name)) problems.push(`Roll number ${roll} is ${who.name} in the software, but ${name} in the file`);
      if (seen.has(roll)) problems.push('This roll number appears twice');
      seen.add(roll);
      const cells = cols.map((c, ci) => {
        const m = map[c.id];
        if (!m) return who?.cells[ci] ?? '';
        const v = m === '#questions' ? (c.questions!.some((q) => isAbsent(line[qCols.get(q.no) ?? -1] ?? '')) ? 'AB' : c.questions!.map((q) => (line[qCols.get(q.no) ?? -1] ?? '').trim() || '-').join(',')) : c.questions ? (line[head.indexOf(m)] ?? '').trim() : cleanMark(line[head.indexOf(m)] ?? '');
        const p = cellProblem(v, c);
        if (p) problems.push(`${c.label}: ${p}`);
        return v;
      });
      return { line: i + 1, roll, who, cells, problems };
    });
  }, [table, map, head, cols, byRoll, qCols]);
  const bad = checked.filter((r) => r.problems.length);
  const pick = (k: string, label: string, questions = false) => <label key={k} className="field"><span>{label}</span><select value={map[k] ?? ''} onChange={(e) => setMap({ ...map, [k]: e.target.value })}><option value="">Not in this file</option>{questions && qCols.size > 0 && <option value="#questions">One column per question ({qCols.size} found)</option>}{[...new Set(head)].filter(Boolean).map((h) => <option key={h}>{h}</option>)}</select></label>;
  return <div className="grid gap-6">
    <div className="grid gap-2"><input ref={input} type="file" accept=".pdf,.xlsx,.csv,.tsv" aria-label="Marks file" onChange={(e) => choose(e.target.files?.[0])} /><small className="hint">PDF, Excel or CSV from OMR software or Google Sheets. Write AB for absent students.</small></div>
    <div aria-live="polite">{busy && <p>Working…</p>}{msg && <p className={`note ${msg.bad ? 'note-bad' : 'note-good'}`}>{msg.text}</p>}</div>
    {table && <>
      <section className="rule"><h2 className="mb-3">Match the columns</h2><div className="grid gap-4 sm:grid-cols-3">{pick('roll', 'Roll number')}{pick('name', 'Name (to double-check)')}{cols.map((c) => pick(c.id, `${c.label}${c.questions ? ' answers' : ` (out of ${c.max})`}`, !!c.questions))}</div></section>
      {map.roll && used.length > 0 && <section className="rule"><h2 className="mb-2">{bad.length ? `${bad.length} of ${checked.length} rows have a problem` : `All ${checked.length} rows are ready`}</h2><p className="mb-3 text-soft">{bad.length ? 'Nothing has been saved. Correct these rows in the file and choose it again.' : `${checked.filter((r) => r.cells.some(isAbsent)).length} absent. ${rows.length - checked.length > 0 ? `${rows.length - checked.length} students are not in the file and will stay as they are.` : ''}`}</p>
        <div className="scroll max-h-96 overflow-y-auto" tabIndex={0}><table className="table"><thead><tr><th>Row</th><th>Roll</th><th>Name</th>{bad.length ? <th>Problem</th> : used.map((c) => <th key={c.id}>{c.label}</th>)}</tr></thead><tbody>{(bad.length ? bad : checked).map((r) => <tr key={r.line}><td>{r.line}</td><td>{r.roll}</td><td>{r.who?.name}</td>{bad.length ? <td className="text-bad">{r.problems.join('; ')}</td> : used.map((c) => <td key={c.id} className="max-w-60 truncate font-mono text-sm">{r.cells[cols.indexOf(c)]}</td>)}</tr>)}</tbody></table></div>
        {!bad.length && <button className="btn btn-main mt-4" disabled={busy} onClick={async () => {
          setBusy(true);
          const res = await saveMarks(testId, checked.map((r) => toRow(r.who!.id, r.cells, cols))).catch(() => ({ error: 'No connection. Nothing was saved; please try again.', ok: undefined }));
          setBusy(false);
          if (res.error) return setMsg({ bad: true, text: res.error });
          localStorage.setItem(memory, JSON.stringify(map));
          router.push(`/tests/${testId}`);
        }}>Save {checked.length} students</button>}</section>}
    </>}
  </div>;
}
