'use client';
import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { importStudents } from '@/actions/admin';
type Row = { line: number; roll_no: string; name: string; section: string; exists: boolean; needsSection: boolean; problem: string | null };
/** A list of students from a file. What is wrong is said in words and can be settled here, without changing the file. */
export function StudentImport({ sections }: { sections: string[] }) {
  const [section, setSection] = useState(''), [state, run, busy] = useActionState(importStudents, {}), input = useRef<HTMLInputElement>(null);
  const rows = (state.data as { rows: Row[] } | undefined)?.rows ?? [], bad = rows.filter((r) => r.problem), old = rows.filter((r) => r.exists), good = rows.filter((r) => !r.problem && !r.exists);
  const reasons = [...bad.reduce((m, r) => m.set(r.problem!, (m.get(r.problem!) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]), noSection = bad.some((r) => r.needsSection);
  const send = (k: string, v: string | File, sec = section) => { const f = new FormData(); f.set(k, v); f.set('section', sec); startTransition(() => run(f)); };
  // On a slow connection a file can be chosen before this page is ready; pick it up then
  useEffect(() => { const f = input.current?.files?.[0]; if (f) send('file', f); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const table = (list: Row[], why = false) => <div className="scroll max-h-72 overflow-y-auto" tabIndex={0}><table className="table"><thead><tr><th>No.</th><th>Roll number</th><th>Name</th><th>Section</th></tr></thead><tbody>{list.map((r) => <tr key={r.line}><td>{r.line}</td><td>{r.roll_no || '—'}</td><td>{r.name || '—'}{why && <p className="text-bad">{r.problem}</p>}</td><td>{r.section || '—'}</td></tr>)}</tbody></table></div>;
  return <div className="grid gap-3">
    <input ref={input} type="file" accept=".pdf,.xlsx,.csv,.tsv,application/pdf" aria-label="Student file" onChange={(e) => e.target.files?.[0] && send('file', e.target.files[0])} />
    <small className="hint">PDF, Excel or CSV, with the headings Roll number and Name. Section is optional.</small>
    <div aria-live="polite" className="empty:hidden">{busy && <p>Working…</p>}{state.error && <p className="note note-bad">{state.error}</p>}{state.ok && <p className="note note-good">{state.ok}</p>}</div>
    {(noSection || section) && rows.length > 0 && <label className="field note note-act max-w-md"><span>Which section are these students in?</span><select aria-label="Section for these students" value={section} disabled={busy} onChange={(e) => { setSection(e.target.value); const f = input.current?.files?.[0]; if (f) send('file', f, e.target.value); }}><option value="">Choose the section</option>{sections.map((x) => <option key={x}>{x}</option>)}</select><small className="hint">Used only for students whose section in the file is missing or not in your list.</small></label>}
    {reasons.length > 0 && <div className="note note-bad"><p><strong>{bad.length} of {rows.length} students cannot be added yet.</strong> Nothing has been saved.</p><ul className="mt-1 list-disc pl-5">{reasons.slice(0, 6).map(([why, n]) => <li key={why}>{why} ({n} student{n === 1 ? '' : 's'})</li>)}</ul></div>}
    {old.length > 0 && <p className="note">{old.length === rows.length ? `All ${old.length} students in this file are already in the software, so there is nothing to add.` : `${old.length} ${old.length === 1 ? 'student is' : 'students are'} already in the software and will be skipped.`}</p>}
    {bad.length > 0 && table(bad, true)}
    {good.length > 0 && <><p className="note note-good">{good.length} {good.length === 1 ? 'student is' : 'students are'} ready to add.</p>{table(good)}<button type="button" className="btn btn-main justify-self-start" disabled={busy} onClick={() => send('rows', JSON.stringify(good))}>Add {good.length} student{good.length === 1 ? '' : 's'}{bad.length > 0 && ` and leave out the other ${bad.length}`}</button></>}
  </div>;
}
