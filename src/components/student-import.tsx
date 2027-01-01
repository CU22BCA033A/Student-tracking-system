'use client';
import { startTransition, useActionState, useEffect, useRef } from 'react';
import { importStudents } from '@/actions/admin';
type Row = { line: number; roll_no: string; name: string; section: string; problem: string | null };
export function StudentImport() {
  const [state, run, busy] = useActionState(importStudents, {});
  const rows = (state.data as { rows: Row[] } | undefined)?.rows ?? [], bad = rows.filter((r) => r.problem);
  const send = (k: string, v: string | File) => { const f = new FormData(); f.set(k, v); startTransition(() => run(f)); };
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { const f = input.current?.files?.[0]; if (f) send('file', f); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="grid gap-3">
    <input ref={input} type="file" accept=".xlsx,.csv" aria-label="Student file" onChange={(e) => e.target.files?.[0] && send('file', e.target.files[0])} />
    <small className="hint">Excel or CSV with the headings Roll number, Name and Section.</small>
    <div aria-live="polite">{busy && <p>Reading…</p>}{state.error && <p className="note note-bad">{state.error}</p>}{state.ok && <p className="note note-good">{state.ok}</p>}</div>
    {rows.length > 0 && <><p className={`note ${bad.length ? 'note-bad' : 'note-good'}`}>{bad.length ? `${bad.length} of ${rows.length} rows have a problem. Fix them in the file and choose it again. Nothing has been saved.` : `All ${rows.length} rows are ready.`}</p>
      <div className="scroll max-h-72 overflow-y-auto" tabIndex={0}><table className="table"><thead><tr><th>Row</th><th>Roll number</th><th>Name</th><th>Section</th><th>Problem</th></tr></thead><tbody>{(bad.length ? bad : rows).map((r) => <tr key={r.line}><td>{r.line}</td><td>{r.roll_no}</td><td>{r.name}</td><td>{r.section}</td><td className="text-bad">{r.problem}</td></tr>)}</tbody></table></div>
      {!bad.length && <button className="btn btn-main justify-self-start" disabled={busy} onClick={() => send('rows', JSON.stringify(rows))}>Add {rows.length} students</button>}</>}
  </div>;
}
