'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createFromResult, readResult, roster, setTestDate } from '@/actions/results';
import { saveMarks, saveParts } from '@/actions/tests';
import { markColumns, matchRows, type Choices, type MarkCol, type Person, type Sheet } from '@/engine/result-sheet';

export type Pattern = { exam_code: string; duration_min: number; sections: { subject: string; kind: string; count: number; marks: number; negative: number }[] };
type Subject = { code: string; name: string; board: number };
type Part = { id: string; code: string; label: string; max: number; min: number };
type Props = { subjects: Subject[]; patterns: Pattern[]; today: string; existing?: { id: string; held_on: string; parts: Part[]; offers: { code: string; name: string }[] }; onRead?: (open: boolean) => void };
type Ready = { sheet: Sheet; people: Person[]; teaches: Record<string, string[]> | null; file: string };
const EXAMS: [string, string][] = [['NEET', 'NEET'], ['JEE_MAIN', 'JEE Main'], ['KCET', 'KCET'], ['BOARD', 'Board']];
const long = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** A result sheet in any layout → what was found → anything doubtful is settled by a person → saved exactly as printed. */
export function ResultUpload(props: Props) {
  const [ready, setReady] = useState<Ready>(), [error, setError] = useState(''), [busy, setBusy] = useState(false), input = useRef<HTMLInputElement>(null);
  async function choose(file?: File) {
    if (!file) return;
    setBusy(true); setError(''); setReady(undefined); props.onRead?.(false);
    const f = new FormData(); f.set('file', file);
    const [sheet, list] = file.size > 3.5 * 1024 * 1024 ? [{ error: 'The file must be 3.5 MB or smaller.', data: undefined }, { error: '', data: undefined }] : await Promise.all([readResult(f), roster()]).catch(() => [{ error: 'The file could not be sent. Check your connection and try again.', data: undefined }, { error: '', data: undefined }]);
    setBusy(false);
    if (!sheet.data || !list.data) return setError(sheet.error || list.error || 'The file could not be read.');
    setReady({ sheet: sheet.data, ...list.data, file: file.name }); props.onRead?.(true);
  }
  // On a slow connection a file can be chosen before this page is ready; pick it up then
  useEffect(() => { void choose(input.current?.files?.[0]); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="grid gap-6">
    <div className="rounded-md border-2 border-dashed border-teal bg-surface p-5" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void choose(e.dataTransfer.files[0]); }}>
      <label className="field"><span className="text-lg">Upload the result sheet</span><input ref={input} type="file" accept=".pdf,.xlsx,.csv,.tsv,application/pdf" onChange={(e) => choose(e.target.files?.[0])} /></label>
      <p className="hint mt-2">PDF, Excel or CSV, in any layout. Short names such as PHY, CHE and MAT are understood. You check everything before it is saved. The file itself is not kept.</p>
    </div>
    <div aria-live="polite" className="empty:hidden">{busy && <p>Reading the file…</p>}{error && <p className="note note-bad">{error}</p>}</div>
    {ready && <Review key={ready.file + ready.sheet.rows.length} {...props} {...ready} />}
  </div>;
}

function Review({ sheet, people, teaches, file, subjects, patterns, today, existing }: Props & Ready) {
  const router = useRouter(), [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ bad?: boolean; text: string }>(), [sure, setSure] = useState(false), [choices, setChoices] = useState<Choices>({});
  const taught = useMemo(() => (teaches ? new Set(Object.values(teaches).flat()) : null), [teaches]);
  const found = sheet.subjects.filter((s) => !taught || taught.has(s.code)), codes = new Set(sheet.subjects.map((s) => s.code));
  const [exam, setExam] = useState(sheet.exam ?? (codes.has('CSC') || codes.has('LN1') || codes.has('LN2') ? 'BOARD' : codes.has('BIO') && !codes.has('MAT') ? 'NEET' : codes.has('MAT') && !codes.has('BIO') ? 'JEE_MAIN' : 'KCET'));
  const usual = (code: string, e = exam) => (e === 'BOARD' ? subjects.find((s) => s.code === code)?.board ?? 0 : patterns.find((p) => p.exam_code === e)?.sections.filter((x) => x.subject === code).reduce((a, x) => a + x.count * x.marks, 0) ?? 0);
  const highest = (col: number) => Math.max(0, ...sheet.rows.map((r) => Number(r.cells[col])).filter(Number.isFinite));
  const printedFull = sheet.subjects.length > 1 && sheet.subjects.every((s) => s.max && s.max === usual(s.code));
  const [kind, setKind] = useState(printedFull || /\b(full|grand)\b/i.test(sheet.title ?? '') ? 'full' : /\bchapter\b/i.test(sheet.title ?? '') ? 'chapter' : 'part');
  const [name, setName] = useState(sheet.title ?? ''), [date, setDate] = useState(existing?.held_on ?? sheet.dates[0] ?? ''), [minutes, setMinutes] = useState(String(kind === 'full' ? patterns.find((p) => p.exam_code === exam)?.duration_min ?? 180 : 60));
  const [who, setWho] = useState({ roll: sheet.roll, name: sheet.name });
  // For a new test the keys are subjects; for an existing one they are its subject rows
  const keys = existing ? existing.parts.map((p) => ({ key: p.id, code: p.code, label: p.label })) : subjects.filter((s) => !taught || taught.has(s.code)).map((s) => ({ key: s.code, code: s.code, label: s.name }));
  // The column found for each subject, unless a person chose another one (null: not in this file)
  const [chosen, setChosen] = useState<Record<string, number | null>>({}), [open, setOpen] = useState<Record<string, boolean>>({});
  const map: Record<string, number> = Object.fromEntries(keys.flatMap((k) => { const c = k.key in chosen ? chosen[k.key] : found.find((s) => s.code === k.code)?.col; return c == null ? [] : [[k.key, c]]; }));
  const numeric = useMemo(() => markColumns(sheet), [sheet]), first = (i: number) => sheet.columns[i].samples.join(', ');
  // Subjects in the file that an existing test does not have yet
  const extra = existing ? existing.offers.filter((o) => found.some((s) => s.code === o.code) && !existing.parts.some((p) => p.code === o.code)) : [], same = existing && new Set(existing.parts.map((p) => p.max)).size === 1 ? existing.parts[0].max : null;
  const printed = (key: string) => sheet.subjects.find((s) => s.col === map[key])?.max ?? null;
  const [max, setMax] = useState<Record<string, string>>({});
  const maxOf = (key: string, code: string) => { if (existing) return existing.parts.find((p) => p.id === key)!.max; const v = max[key] ?? String(printed(key) ?? (kind === 'full' && usual(code) >= highest(map[key]) ? usual(code) : '')); return Number(v) > 0 ? Number(v) : null; };
  const cols: MarkCol[] = keys.filter((k) => map[k.key] != null).map((k) => { const m = maxOf(k.key, k.code); return { ...k, col: map[k.key], max: m, min: existing ? existing.parts.find((p) => p.id === k.key)!.min : m && (exam === 'NEET' || exam === 'JEE_MAIN') ? -Math.ceil(m / 4) : 0 }; });
  const { rows, totals } = matchRows({ ...sheet, ...who }, people, cols, choices, teaches ? (sec, code) => !!teaches[sec]?.includes(code) : undefined);
  const use = rows.filter((r) => !r.out), bad = use.filter((r) => r.problems.length), check = use.filter((r) => !r.problems.length && r.checks.length), fine = use.filter((r) => !r.problems.length && !r.checks.length), save = use.filter((r) => r.status && r.student), and = (x: string[]) => new Intl.ListFormat('en-IN').format(x);
  const lost = bad.filter((r) => !r.student), absent = save.filter((r) => r.status === 'absent').length, sections = [...new Set(save.map((r) => r.student?.section).filter(Boolean))].sort();
  const offered = (code: string) => exam === 'BOARD' || usual(code) > 0;
  const stop = !cols.length ? 'Choose the column of at least one subject.' : who.roll == null && who.name == null ? 'Choose the column with the roll number or the name.' : new Set(cols.map((c) => c.col)).size < cols.length ? 'Two subjects use the same column.' : cols.some((c) => c.max == null) ? `Enter the maximum marks for ${and(cols.filter((c) => c.max == null).map((c) => c.label))}. The file does not show this.` : !existing && cols.some((c) => !offered(c.code)) ? `${EXAMS.find(([k]) => k === exam)![1]} has no ${cols.find((c) => !offered(c.code))!.label}. Choose another pattern.` : bad.length ? `${bad.length} ${bad.length === 1 ? 'row needs' : 'rows need'} your decision first.` : !save.length ? 'There are no marks to save.' : !existing && !name.trim() ? 'Give the test a name.' : !date ? 'Enter the date. It was not found in the file.' : check.length && !sure ? 'Please look at the rows marked "Check" and tick the box.' : '';
  const column = (i: number) => `${sheet.columns[i].label}${sheet.columns[i].samples.length ? ` (${sheet.columns[i].samples.slice(0, 2).join(', ')}…)` : ''}`;
  const options = sheet.columns.map((_, i) => <option key={i} value={i}>{column(i)}</option>);
  const out = (lines: number[], v: boolean) => setChoices((c) => ({ ...c, out: { ...c.out, ...Object.fromEntries(lines.map((l) => [l, v])) } }));
  const marks = (r: (typeof rows)[number]) => Object.fromEntries(cols.map((c, i) => [c.key, r.cells[i] === '' || r.status === 'absent' ? null : Number(r.cells[i])]));
  async function submit() {
    setBusy(true); setMsg(undefined);
    const lines = save.map((r) => ({ student: r.student!.id, status: r.status!, marks: marks(r) }));
    const res = existing ? await saveMarks(existing.id, lines.map(({ marks: m, ...r }) => ({ ...r, parts: Object.fromEntries(Object.entries(m).filter(([, v]) => v != null)) }))).catch(() => ({ error: 'No connection. Nothing was saved; please try again.' }))
      : await createFromResult({ name, held_on: date, exam_code: exam, kind, duration_min: minutes, file, parts: cols.map((c) => ({ code: c.key, max: c.max })), rows: lines }).catch(() => ({ error: 'No connection. Please open Tests to see whether it was saved before you try again.' }));
    if (res.error) { setBusy(false); return setMsg({ bad: true, text: res.error }); }
    router.push(`/tests/${existing?.id ?? (res as { data?: string }).data}`);
  }
  const line = (r: (typeof rows)[number]) => <tr key={r.line}><td>{r.line}</td><td>{r.roll || '—'}</td><td className="min-w-56">{r.problems.length && !r.student ? <><span>{r.name || '—'}</span><select aria-label={`Student for row ${r.line}`} className="my-1 block w-full max-w-64" value="" onChange={(e) => setChoices((c) => ({ ...c, students: { ...c.students, [r.line]: e.target.value } }))}><option value="">Choose the student</option>{people.map((p) => <option key={p.id} value={p.id}>{p.roll} {p.name} ({p.section})</option>)}</select></> : <>{r.student?.name}<span className="hint"> {r.student?.section}</span></>}{r.problems.map((p) => <p key={p} className="text-bad">{p}</p>)}{r.checks.map((p) => <p key={p}><strong>Check:</strong> {p}</p>)}{r.problems.length > 0 && <button type="button" className="link" onClick={() => out([r.line], true)}>Leave this row out</button>}</td>
    {cols.map((c, j) => { const edited = choices.cells?.[`${r.line}:${c.key}`] != null, wrong = r.problems.some((p) => p.startsWith(`${c.label}:`)); return <td key={c.key} className="num">{wrong || edited ? <input aria-label={`${c.label} for row ${r.line}`} className="w-20 text-right" aria-invalid={wrong} defaultValue={r.cells[j]} onBlur={(e) => { const v = e.target.value; if (v !== r.cells[j]) setChoices((x) => ({ ...x, cells: { ...x.cells, [`${r.line}:${c.key}`]: v.trim() } })); }} /> : r.status === 'absent' ? 'AB' : r.cells[j] || '—'}</td>; })}</tr>;
  const table = (list: typeof rows, label: string) => <div className="scroll max-h-[32rem] overflow-y-auto" tabIndex={0} aria-label={label}><table className="table"><thead><tr><th>No.</th><th>Roll</th><th>Student</th>{cols.map((c) => <th key={c.key} className="num">{c.label}</th>)}</tr></thead><tbody>{list.map(line)}</tbody></table></div>;
  return <div className="grid gap-8">
    <p className="note note-good">{sheet.rows.length} students found in {file}. {sheet.dates[0] ? <>Date in the file: <strong>{long(sheet.dates[0])}</strong>.</> : 'No date was found in the file.'}</p>
    {!existing ? <section className="rule"><h2 className="mb-3">The test</h2><div className="grid gap-4 sm:grid-cols-3"><label className="field sm:col-span-2"><span>Test name</span><input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} required /></label>
      <label className="field"><span>Date held</span><input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} required /><small className="hint">{!sheet.dates.length ? 'Not in the file, so please enter it' : date === sheet.dates[0] ? 'Taken from the file' : `The file says ${long(sheet.dates[0])}`}{sheet.dates.length > 1 && <>. Also in the file: {sheet.dates.filter((d) => d !== date).map((d) => <button key={d} type="button" className="link mr-2" onClick={() => setDate(d)}>{long(d)}</button>)}</>}</small></label>
      <label className="field"><span>Pattern</span><select value={exam} onChange={(e) => setExam(e.target.value)}>{EXAMS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><small className="hint">{sheet.exam ? 'Taken from the file' : 'Not in the file; suggested from the subjects'}</small></label>
      <label className="field"><span>Type of test</span><select value={kind} onChange={(e) => setKind(e.target.value)}><option value="chapter">Chapter test</option><option value="part">Part syllabus</option><option value="full">Full-length mock</option></select><small className="hint">Full-length mocks count most in predictions</small></label>
      <label className="field"><span>Duration (minutes)</span><input type="number" min={1} max={600} value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label></div></section>
      : sheet.dates[0] && sheet.dates[0] !== date && <p className="note note-act flex flex-wrap items-center gap-3">The file says {long(sheet.dates[0])}, but this test is dated {long(date)}. <button className="btn btn-sm" disabled={busy} onClick={async () => { setBusy(true); const r = await setTestDate(existing.id, sheet.dates[0]).catch(() => ({ error: 'No connection.', ok: undefined })); setBusy(false); if (r.ok) setDate(sheet.dates[0]); setMsg({ bad: !r.ok, text: r.error ?? r.ok ?? '' }); }}>Use the date in the file</button></p>}
    <section className="rule"><h2 className="mb-1">Subjects</h2><p className="mb-3 text-soft">{cols.length ? 'These are the marks that will be saved. Check the first few with your sheet.' : 'The subject headings were not recognised. Choose the column for each subject.'}{taught && sheet.subjects.some((s) => !taught.has(s.code)) && ' You can save marks only for the subjects that you teach. An admin can upload the whole sheet.'}</p>
      <div className="grid">{keys.filter((k) => existing || map[k.key] != null || offered(k.code)).map((k) => <div key={k.key} className="grid items-center gap-2 border-b border-line py-3 sm:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)] sm:gap-4"><strong>{k.label}</strong>{map[k.key] != null && !open[k.key] ? <span>Column <strong>{sheet.columns[map[k.key]].label}</strong> <span className="text-soft">First marks: {first(map[k.key])}</span> <button type="button" className="link ml-1" aria-label={`Change the column for ${k.label}`} onClick={() => setOpen({ ...open, [k.key]: true })}>Change</button></span>
          : <select className="w-full" aria-label={`Column for ${k.label}`} value={map[k.key] ?? ''} onChange={(e) => { setChosen({ ...chosen, [k.key]: e.target.value === '' ? null : Number(e.target.value) }); setOpen({ ...open, [k.key]: false }); }}><option value="">No {k.label} marks in this file</option>{numeric.map((c) => <option key={c} value={c}>{sheet.columns[c].label} (first marks: {first(c)})</option>)}</select>}
        {map[k.key] == null ? <span /> : existing ? <span>Out of {maxOf(k.key, k.code)}</span> : <span className="flex flex-wrap items-center gap-2"><span>Out of</span><input aria-label={`Maximum marks for ${k.label}`} type="number" min={1} max={1000} className="w-24" value={max[k.key] ?? maxOf(k.key, k.code) ?? ''} onChange={(e) => setMax({ ...max, [k.key]: e.target.value })} /><small className="hint">{max[k.key] != null ? '' : printed(k.key) ? 'From the file' : maxOf(k.key, k.code) ? 'Usual for this exam; not printed in the file' : `Not printed in the file. Highest mark: ${highest(map[k.key])}`}</small></span>}</div>)}</div>
      {extra.map((x) => <form key={x.code} className="note note-act mt-4 flex flex-wrap items-center gap-3" onSubmit={async (e) => {
        e.preventDefault(); const f = new FormData(e.currentTarget); f.set('test_id', existing!.id); f.set('whole', x.code);
        setBusy(true); const res = await saveParts({}, f).catch(() => ({ error: 'No connection. Please try again.' })); setBusy(false);
        setMsg(res.error ? { bad: true, text: res.error } : undefined); if (!res.error) router.refresh();
      }}><span>The file also has <strong>{x.name}</strong> marks, but this test does not have {x.name}, so they would not be saved.</span><label className="flex items-center gap-2">Out of<input name="max_marks" type="number" min={1} max={400} required className="w-24" aria-label={`Maximum marks for ${x.name}`} defaultValue={sheet.subjects.find((s) => s.code === x.code)?.max ?? same ?? ''} /></label><button className="btn btn-sm" disabled={busy}>Add {x.name} to this test</button></form>)}
      <details className="mt-3" open={who.roll == null && who.name == null}><summary className="link">Roll number and name columns</summary><div className="mt-3 grid max-w-2xl gap-4 sm:grid-cols-2">{(['roll', 'name'] as const).map((k) => <label key={k} className="field"><span>{k === 'roll' ? 'Roll number' : 'Name'}</span><select value={who[k] ?? ''} onChange={(e) => setWho({ ...who, [k]: e.target.value === '' ? null : Number(e.target.value) })}><option value="">Not in this file</option>{options}</select></label>)}</div></details></section>
    {cols.length > 0 && <section className="rule"><h2 className="mb-1">{bad.length ? `${bad.length} of ${use.length} rows need your decision` : `All ${use.length} rows are matched to students`}</h2>
      <p className="mb-3 text-soft">{sections.length > 0 && `Sections: ${sections.join(', ')}. `}{absent > 0 && `${absent} absent. `}{totals && (totals.agree === totals.of ? `The marks add up to the printed total for all ${totals.of} students. ` : totals.agree < totals.of / 2 ? 'The printed total does not match these subjects added together, so it could not be used as a check. ' : `The marks add up to the printed total for ${totals.agree} of ${totals.of} students. `)}</p>
      {lost.length > 1 && <p className="note note-act mb-3 flex flex-wrap items-center gap-3">{lost.length} rows could not be matched to a student{taught ? ' that you teach' : ' in the software'}. If they are not your students, leave them out. <button type="button" className="btn btn-sm" onClick={() => out(lost.map((r) => r.line), true)}>Leave out these {lost.length}</button></p>}
      {bad.length > 0 && <div className="mb-6">{table(bad, 'Rows that need a decision')}</div>}
      {check.length > 0 && <div className="mb-6"><h3 className="mb-2">{check.length} to check</h3>{table(check, 'Rows to check')}<label className="mt-3 flex items-center gap-2"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />I have compared these rows with the sheet and they are right</label></div>}
      {fine.length > 0 && <div><h3 className="mb-2">{fine.length} ready</h3>{table(fine, 'Rows that are ready')}</div>}
      {rows.some((r) => r.out) && <p className="mt-3">{rows.filter((r) => r.out).length} rows left out. <button type="button" className="link" onClick={() => setChoices({ ...choices, out: {} })}>Bring them back</button></p>}
      {sheet.skipped.length > 0 && <details className="mt-3"><summary className="link">{sheet.skipped.length} lines of the file were not read as students</summary><ul className="mt-2 grid gap-1 text-sm text-soft">{sheet.skipped.slice(0, 40).map((x, i) => <li key={i}>{x}</li>)}</ul></details>}
    </section>}
    <div className="grid gap-3"><div className="flex flex-wrap items-center gap-4"><button type="button" className="btn btn-main" disabled={busy || !!stop} onClick={submit}>{busy ? 'Saving…' : existing ? `Save marks for ${save.length} students` : `Create test and save marks for ${save.length} students`}</button>{stop && <span>{stop}</span>}</div><div aria-live="polite" className="empty:hidden">{msg && <p className={`note ${msg.bad ? 'note-bad' : 'note-good'}`}>{msg.text}</p>}</div></div>
  </div>;
}
